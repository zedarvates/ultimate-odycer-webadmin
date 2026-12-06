import { parseContentJson, replaceContentField, stringifyContentJson, type ContentJson } from '../../lib/contentJson'
import { ItemEditorError, parseRevision, sameRevision, validateItemCommand } from '../../services/itemEditor'
import type { ItemCapabilities, ItemCommand, ItemDraft, ItemEditorService, ItemField, ItemIssue, ItemReceipt, ItemSnapshot, ItemValidation, Revision } from '../../types/itemEditor'
export interface PendingStore { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void }
export const sessionPendingStore: PendingStore = {
  get: key => sessionStorage.getItem('uo.item.pending.v1:' + key),
  set: (key, value) => sessionStorage.setItem('uo.item.pending.v1:' + key, value),
  remove: key => sessionStorage.removeItem('uo.item.pending.v1:' + key),
}
export interface DraftRef { id: string; revision: string; state: ItemDraft['state'] }
export interface EditorDocument {
  key: string; raw: string; baselineRaw: string | null; live: Revision
  fields: ItemField[]; warnings: ItemIssue[]; generation: number; dirty: boolean
  savedRaw: string; draft: DraftRef | null; fromAdvanced: boolean
  validation: { generation: number; result: ItemValidation } | null
}
export interface PendingOperation { viewKey: string; command: ItemCommand; submittedRaw: string; localRaw: string; generation: number }
export interface EditorView {
  document: EditorDocument | null; capabilities: ItemCapabilities | null
  loading: boolean; busy: boolean; pending: PendingOperation | null; error: string | null
  notice: string | null; lastReceipt: ItemReceipt | null
}
export function contentField(root: ContentJson, path: string[]): ContentJson | undefined {
  let node: ContentJson | undefined = root
  for (const part of path) {
    if (node === null || typeof node !== 'object' || node.kind !== 'object') return undefined
    node = node.entries.find(([name]) => name === part)?.[1]
  }
  return node
}
export function contentIdentity(raw: string): string | null {
  try { const root = parseContentJson(raw); const value = contentField(root, ['id']) ?? contentField(root, ['item_id']); return typeof value === 'string' ? value : null } catch { return null }
}
const operationId = () => crypto.randomUUID().replaceAll('-', '')
const message = (e: unknown) => e instanceof Error ? e.message : 'Opération de contenu impossible.'
export class ItemEditorController {
  private view: EditorView = { document: null, capabilities: null, loading: false, busy: false, pending: null, error: null, notice: null, lastReceipt: null }
  private listeners = new Set<() => void>()
  private selection = 0
  private active = true
  readonly service: ItemEditorService
  private storage: PendingStore
  constructor(service: ItemEditorService, storage: PendingStore = sessionPendingStore) { this.service = service; this.storage = storage }
  getSnapshot = (): EditorView => this.view
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  activate = () => { this.active = true }
  cancelLoad = () => { ++this.selection; this.active = false }
  private emit(patch: Partial<EditorView>) {
    this.view = { ...this.view, ...patch }
    if (patch.document) {
      const d = patch.document
      try {
        if (d.dirty || d.draft) this.storage.set('work:' + d.key, JSON.stringify({ key: d.key, raw: d.raw, baselineRaw: d.baselineRaw, live: d.live, savedRaw: d.savedRaw, draft: d.draft }))
        else this.storage.remove('work:' + d.key)
      } catch { this.view = { ...this.view, error: 'Conservation locale impossible : enregistrez un brouillon ou exportez votre saisie.' } }
    }
    this.listeners.forEach(listener => listener())
  }
  private restoreWork(key: string, current: EditorDocument): EditorDocument {
    const saved = this.storage.get('work:' + key)
    if (!saved) return current
    const work = JSON.parse(saved) as Partial<EditorDocument>
    if (work.key !== key || typeof work.raw !== 'string' || typeof work.savedRaw !== 'string' || (work.baselineRaw !== null && typeof work.baselineRaw !== 'string')) throw new Error('Travail local illisible ; conservez ses données avant toute nouvelle écriture.')
    const live = parseRevision(work.live)
    const draft = work.draft ?? null
    if (draft && (!/^[a-f0-9]{32}$/.test(draft.id) || !/^[a-f0-9]{64}$/.test(draft.revision) || !['editing', 'published', 'discarded'].includes(draft.state))) throw new Error('Référence de brouillon locale invalide.')
    const warnings = [...current.warnings]
    if (!sameRevision(live, current.live)) warnings.push({ path: '', code: 'canonical_changed_since_local_work' })
    return { ...current, raw: work.raw, savedRaw: work.savedRaw, baselineRaw: work.baselineRaw, live, draft,
      dirty: work.raw !== work.savedRaw, fromAdvanced: true, warnings, validation: null }
  }
  private stored(key: string): PendingOperation | null {
    const raw = this.storage.get(key)
    if (!raw) return null
    const record = JSON.parse(raw) as PendingOperation
    validateItemCommand(record.command)
    if (record.viewKey !== key || typeof record.submittedRaw !== 'string' || typeof record.localRaw !== 'string' || typeof record.generation !== 'number') throw new Error('Référence locale d’opération invalide.')
    return record
  }
  private fromSnapshot(s: ItemSnapshot): EditorDocument {
    return { key: s.catalog_key, raw: s.document_json, baselineRaw: s.document_json, live: s.live_revision,
      fields: s.fields, warnings: s.warnings, generation: 0, dirty: false, savedRaw: s.document_json, draft: null, fromAdvanced: false, validation: null }
  }
  async load(key: string, draft?: { id: string; revision: string }): Promise<void> {
    this.active = true
    const request = ++this.selection
    this.emit({ loading: true, document: null, error: null, notice: null, pending: null, busy: false })
    try {
      const capabilities = await this.service.capabilities()
      let next: EditorDocument
      if (draft) {
        const d = await this.service.readDraft(draft.id, draft.revision)
        if (d.catalog_key !== key) throw new Error('Identité de brouillon incohérente.')
        const validation = await this.service.validate(key, d.document_json)
        next = { key, raw: d.document_json, baselineRaw: d.base_document_json, live: d.expected_live,
          fields: validation.fields, warnings: validation.warnings, generation: 0, dirty: false, savedRaw: d.document_json,
          draft: { id: d.draft_id, revision: d.draft_revision, state: d.state }, fromAdvanced: !validation.valid, validation: { generation: 0, result: validation } }
      } else {
        const s = await this.service.open(key)
        if (s.catalog_key !== key) throw new Error('Identité de document incohérente.')
        next = this.fromSnapshot(s)
      }
      if (request !== this.selection) return
      next = this.restoreWork(key, next)
      const pending = this.stored(key)
      if (pending) next = { ...next, raw: pending.localRaw, generation: pending.generation, dirty: true, fromAdvanced: true, validation: null }
      this.emit({ document: next, capabilities, loading: false, pending })
      await this.validateCurrent()
    } catch (e) { if (request === this.selection) this.emit({ loading: false, error: message(e) }) }
  }
  setRaw(raw: string, advanced = true): void {
    const d = this.view.document
    if (!d || raw === d.raw) return
    let pending = this.view.pending
    if (pending) {
      pending = { ...pending, localRaw: raw }
      try { this.storage.set(pending.viewKey, JSON.stringify(pending)) } catch { this.emit({ error: 'Conservation locale impossible : gardez la page ouverte et exportez votre saisie.' }) }
    }
    this.emit({ document: { ...d, raw, generation: d.generation + 1, dirty: raw !== d.savedRaw, fromAdvanced: advanced, validation: null }, pending, notice: null })
  }
  setField(path: string[], value: ContentJson): void {
    const d = this.view.document
    if (!d) return
    try { this.setRaw(stringifyContentJson(replaceContentField(parseContentJson(d.raw), path, value)), false) } catch (e) { this.emit({ error: message(e) }) }
  }
  async validateCurrent(): Promise<void> {
    const d = this.view.document
    if (!d) return
    const request = this.selection
    try {
      parseContentJson(d.raw)
      const result = await this.service.validate(d.key, d.raw)
      const current = this.view.document
      if (request !== this.selection || !current || current.key !== d.key || current.generation !== d.generation) return
      this.emit({ document: { ...current, fields: result.fields.length ? result.fields : current.fields, warnings: result.warnings, validation: { generation: d.generation, result } } })
    } catch (e) {
      if (request === this.selection && this.view.document?.generation === d.generation) this.emit({ error: message(e) })
    }
  }
  canSave(): boolean {
    const d = this.view.document
    if (!d || !d.dirty || this.view.busy || this.view.pending || !this.view.capabilities?.available || !this.view.capabilities.commands.includes('save_draft')) return false
    try { parseContentJson(d.raw); return true } catch { return false }
  }
  canPublish(): boolean {
    const d = this.view.document
    if (!d || d.dirty || !d.draft || d.draft.state !== 'editing' || this.view.busy || this.view.pending || d.validation?.generation !== d.generation || !d.validation.result.valid || !this.view.capabilities?.available || !this.view.capabilities.commands.includes('publish')) return false
    return d.baselineRaw === null || contentIdentity(d.raw) === contentIdentity(d.baselineRaw)
  }
  async saveDraft(): Promise<void> {
    const d = this.view.document
    if (!d || !this.canSave()) return
    await this.run({ schema_version: 1, operation_id: operationId(), action: 'save_draft', catalog_key: d.key, expected_live: d.live,
      draft_id: d.draft?.id ?? operationId(), expected_draft: d.draft ? { kind: 'sha256', value: d.draft.revision } : { kind: 'absent' }, document_json: d.raw })
  }
  async publish(): Promise<void> {
    const d = this.view.document
    if (!d?.draft || !this.canPublish()) return
    await this.run({ schema_version: 1, operation_id: operationId(), action: 'publish', catalog_key: d.key, expected_live: d.live,
      draft_id: d.draft.id, expected_draft: { kind: 'sha256', value: d.draft.revision } })
  }
  async discardDraft(): Promise<void> {
    const d = this.view.document
    if (!d?.draft || this.view.busy || this.view.pending) return
    await this.run({ schema_version: 1, operation_id: operationId(), action: 'discard_draft', catalog_key: d.key, expected_live: d.live,
      draft_id: d.draft.id, expected_draft: { kind: 'sha256', value: d.draft.revision } })
  }
  async duplicate(key: string, runtimeId: string): Promise<void> {
    const d = this.view.document
    if (!d || d.dirty || d.draft || d.live.kind !== 'sha256' || this.view.busy || this.view.pending) return
    await this.run({ schema_version: 1, operation_id: operationId(), action: 'duplicate', catalog_key: key, expected_live: { kind: 'absent' },
      source_key: d.key, expected_source: d.live, new_runtime_id: runtimeId, draft_id: operationId(), expected_draft: { kind: 'absent' } })
  }
  async restore(historyId: string): Promise<void> {
    const d = this.view.document
    if (!d || d.dirty || this.view.busy || this.view.pending) return
    await this.run({ schema_version: 1, operation_id: operationId(), action: 'restore', catalog_key: d.key, expected_live: d.live, history_id: historyId })
  }
  async resumeLegacy(): Promise<void> {
    const d = this.view.document
    if (!d || d.dirty || this.view.busy || this.view.pending) return
    try {
      const legacy = await this.service.legacyDraft(d.key)
      if (this.view.document?.key === d.key && this.view.document.generation === d.generation) this.setRaw(legacy.document_json, true)
    } catch (e) { this.emit({ error: message(e) }) }
  }
  private async run(command: ItemCommand): Promise<void> {
    const d = this.view.document
    if (!d || this.view.busy || this.view.pending) return
    try { validateItemCommand(command) } catch (e) { this.emit({ error: message(e) }); return }
    const pending: PendingOperation = { viewKey: d.key, command, submittedRaw: d.raw, localRaw: d.raw, generation: d.generation }
    try { this.storage.set(d.key, JSON.stringify(pending)) } catch { this.emit({ error: 'Impossible de conserver la référence de l’opération : aucune requête envoyée.' }); return }
    this.emit({ busy: true, pending, error: null, notice: null })
    await this.send(pending)
  }
  private async send(record: PendingOperation): Promise<void> {
    try { await this.finish(record, await this.service.command(record.command)) } catch (e) {
      const definitive = e instanceof ItemEditorError && e.status !== undefined && [400, 401, 403, 404, 405, 409, 413, 422, 428].includes(e.status)
      if (definitive) this.storage.remove(record.viewKey)
      if (this.view.document?.key === record.viewKey) this.emit({ busy: false, pending: definitive ? null : this.view.pending ?? record, error: message(e) })
    }
  }
  async retryPending(): Promise<void> { const p = this.view.pending; if (!p || this.view.busy) return; this.emit({ busy: true, error: null }); await this.send(p) }
  async resolvePending(): Promise<void> {
    const p = this.view.pending; if (!p || this.view.busy) return
    this.emit({ busy: true, error: null })
    try { await this.finish(p, await this.service.receipt(p.command.operation_id)) } catch (e) { this.emit({ busy: false, error: message(e) }) }
  }
  private async finish(record: PendingOperation, receipt: ItemReceipt): Promise<void> {
    const command = record.command
    if (receipt.operation_id !== command.operation_id || receipt.catalog_key !== command.catalog_key || receipt.action !== command.action) throw new Error('Reçu incohérent : conserver la référence de l’opération.')
    if (receipt.state === 'indeterminate') {
      if (this.view.document?.key === record.viewKey) this.emit({ busy: false, error: 'Résultat indéterminé. Résolvez le reçu ou réessayez la même opération.', pending: this.view.pending ?? record })
      return
    }
    const d = this.view.document
    if (!this.active || !d || d.key !== record.viewKey) return
    if (command.action !== 'duplicate') this.storage.remove(record.viewKey)
    if (receipt.state !== 'committed') { this.emit({ busy: false, pending: null, error: 'Opération annulée ou refusée ; votre saisie est conservée.', lastReceipt: receipt }); return }
    if (command.action === 'duplicate') {
      if (!receipt.draft_id || !receipt.draft_revision) throw new Error('Référence du brouillon manquante.')
      await this.load(command.catalog_key, { id: receipt.draft_id, revision: receipt.draft_revision })
      if (this.active && this.view.document?.key === command.catalog_key) {
        this.storage.remove(record.viewKey)
        this.emit({ lastReceipt: receipt, notice: 'Copie créée comme brouillon.' })
      }
      return
    }
    let next = d
    let notice = 'Opération enregistrée.'
    if (command.action === 'save_draft') {
      if (!receipt.draft_id || !receipt.draft_revision) throw new Error('Référence du brouillon manquante.')
      next = { ...d, draft: { id: receipt.draft_id, revision: receipt.draft_revision, state: 'editing' }, savedRaw: command.document_json, dirty: d.raw !== command.document_json }
      notice = 'Brouillon enregistré.'
    } else if (command.action === 'publish') {
      next = { ...d, live: receipt.after, baselineRaw: record.submittedRaw, savedRaw: record.submittedRaw, draft: null, dirty: d.raw !== record.submittedRaw }
      notice = 'Publié sur disque. Le chargement en jeu est une étape distincte.'
    } else if (command.action === 'discard_draft') { next = { ...d, draft: null, savedRaw: d.baselineRaw ?? '', dirty: d.raw !== d.baselineRaw }; notice = 'Brouillon abandonné ; la saisie locale reste disponible.' }
    else if (command.action === 'restore') {
      this.storage.remove('work:' + d.key)
      const selection = this.selection
      await this.load(d.key)
      if (this.active && this.selection === selection + 1 && this.view.document?.key === d.key) this.emit({ lastReceipt: receipt, notice: 'Version restaurée sur disque.' })
      return
    }
    this.emit({ document: next, busy: false, pending: null, lastReceipt: receipt, notice, error: null })
  }
  async newDraftFromCurrentBase(): Promise<void> {
    const d = this.view.document
    if (!d || this.view.busy || this.view.pending) return
    try {
      const current = await this.service.open(d.key)
      if (this.view.document?.key !== d.key || this.view.document.generation !== d.generation) return
      this.emit({ document: { ...d, live: current.live_revision, baselineRaw: current.document_json, draft: null, savedRaw: current.document_json, dirty: d.raw !== current.document_json }, error: null,
        notice: 'Nouvelle base sélectionnée explicitement. Vérifiez les différences avant de créer un nouveau brouillon.' })
    } catch (e) { this.emit({ error: message(e) }) }
  }
  async reloadPublished(): Promise<void> {
    const d = this.view.document
    if (!d || this.view.busy || this.view.pending) return
    this.storage.remove('work:' + d.key)
    await this.load(d.key)
  }
}
