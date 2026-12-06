import { describe, expect, it } from 'vitest'
import { ItemEditorController, type PendingStore } from './itemEditorState'
import { itemCapabilities, itemRaw, itemReceipt, itemSnapshot } from '../../test/itemEditorFixtures'
import type { ItemCommand, ItemEditorService, ItemReceipt } from '../../types/itemEditor'
function setup() {
  let resolve!: (value: ItemReceipt) => void
  let command: ItemCommand | null = null
  const map = new Map<string, string>()
  const pending: PendingStore = { get: k => map.get(k) ?? null, set: (k, v) => { map.set(k, v) }, remove: k => { map.delete(k) } }
  const service: ItemEditorService = {
    capabilities: async () => itemCapabilities, open: async key => ({ ...itemSnapshot, catalog_key: key }),
    validate: async () => ({ valid: true, document_sha256: 'a'.repeat(64), errors: [], warnings: [], fields: itemSnapshot.fields }),
    command: async c => { command = c; return new Promise<ItemReceipt>(r => { resolve = r }) },
    receipt: async () => { throw new Error('unresolved') }, history: async () => ({ entries: [], next_cursor: null }),
    readHistory: async () => { throw new Error('unused') }, readDraft: async () => { throw new Error('unused') },
    legacyDraft: async key => ({ catalog_key: key, document_json: itemRaw }),
  }
  const model = new ItemEditorController(service, pending)
  return { model, service, pending, command: () => command!, resolve: () => resolve({ ...itemReceipt, operation_id: command!.operation_id, action: command!.action,
    before: command!.expected_live, draft_id: 'draft_id' in command! ? command!.draft_id : null, draft_revision: 'b'.repeat(64) }) }
}
describe('item editor state and asynchronous operation identity', () => {
  it('shows the restored canonical document instead of reapplying the cached saved draft', async () => {
    const { model, service, resolve, pending } = setup()
    await model.load('herb_item')
    model.setField(['name'], 'Brouillon')
    const save = model.saveDraft(); resolve(); await save
    expect(pending.get('work:herb_item')).not.toBeNull()
    const restored = itemRaw.replace('Herbe', 'Restaurée')
    const live = { kind: 'sha256' as const, value: 'c'.repeat(64) }
    service.open = async () => ({ ...itemSnapshot, document_json: restored, live_revision: live })
    service.command = async c => ({ ...itemReceipt, action: c.action, operation_id: c.operation_id, before: c.expected_live, after: live })
    await model.restore('1'.repeat(32))
    expect(model.getSnapshot().document?.raw).toBe(restored)
    expect(model.getSnapshot().document?.draft).toBeNull()
    expect(model.getSnapshot().document?.live).toEqual(live)
    expect(pending.get('work:herb_item')).toBeNull()
  })
  it('keeps a newer local edit after an older draft save resolves', async () => {
    const { model, resolve } = setup()
    await model.load('herb_item')
    model.setField(['name'], 'B')
    const saving = model.saveDraft()
    model.setField(['name'], 'C')
    resolve(); await saving
    expect(model.getSnapshot().document?.raw).toContain('"name":"C"')
    expect(model.getSnapshot().document?.dirty).toBe(true)
    expect(model.canPublish()).toBe(false)
    expect(model.getSnapshot().document?.draft?.revision).toBe('b'.repeat(64))
  })
  it('keeps the same command identity after an unknown network outcome', async () => {
    const { model, service, pending } = setup()
    await model.load('herb_item'); model.setField(['name'], 'B')
    let first: ItemCommand | null = null
    service.command = async c => { first = c; throw new Error('network lost') }
    await model.saveDraft()
    expect(model.getSnapshot().pending?.command.operation_id).toBe(first!.operation_id)
    expect(pending.get('herb_item')).not.toBeNull()
    service.command = async c => { expect(c).toEqual(first); return { ...itemReceipt, action: c.action, operation_id: c.operation_id,
      before: c.expected_live, draft_id: 'draft_id' in c ? c.draft_id : null, draft_revision: 'b'.repeat(64) } }
    await model.retryPending()
    expect(model.getSnapshot().pending).toBeNull()
    expect(pending.get('herb_item')).toBeNull()
  })
  it('discards an older open response after another object is selected', async () => {
    const { model, service } = setup()
    let old!: (snapshot: typeof itemSnapshot) => void
    service.open = async key => key === 'old' ? new Promise(resolve => { old = resolve }) : { ...itemSnapshot, catalog_key: key }
    const opening = model.load('old')
    await model.load('current')
    old({ ...itemSnapshot, catalog_key: 'old' }); await opening
    expect(model.getSnapshot().document?.key).toBe('current')
  })
  it('retains local work across a route reload and keeps the original baseline', async () => {
    const { model, service, pending } = setup()
    await model.load('herb_item'); model.setField(['name'], 'Travail local')
    const reopened = new ItemEditorController(service, pending)
    await reopened.load('herb_item')
    expect(reopened.getSnapshot().document?.raw).toContain('Travail local')
    expect(reopened.getSnapshot().document?.dirty).toBe(true)
    expect(reopened.getSnapshot().document?.baselineRaw).toBe(itemRaw)
  })
  it('keeps a completed operation reference until its original view can acknowledge it', async () => {
    const { model, resolve, pending } = setup()
    await model.load('herb_item'); model.setField(['name'], 'B')
    const save = model.saveDraft()
    await model.load('other')
    resolve(); await save
    expect(model.getSnapshot().document?.key).toBe('other')
    expect(pending.get('herb_item')).not.toBeNull()
  })
})
