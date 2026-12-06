import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ItemEditor from './ItemEditor'
import { itemCapabilities, itemRaw, itemReceipt, itemSnapshot } from '../../test/itemEditorFixtures'
import type { ItemEditorService } from '../../types/itemEditor'
import type { DraftRef, PendingStore } from './itemEditorState'
function fixture() {
  const memory = new Map<string, string>()
  const pending: PendingStore = { get: key => memory.get(key) ?? null, set: (key, value) => { memory.set(key, value) }, remove: key => { memory.delete(key) } }
  const service: ItemEditorService = {
    capabilities: async () => itemCapabilities, open: async () => itemSnapshot,
    validate: async () => ({ valid: true, document_sha256: 'a'.repeat(64), errors: [], warnings: [], fields: itemSnapshot.fields }),
    command: async c => ({ ...itemReceipt, operation_id: c.operation_id, action: c.action, before: c.expected_live,
      after: c.action === 'publish' ? { kind: 'sha256', value: 'c'.repeat(64) } : c.expected_live,
      draft_id: 'draft_id' in c ? c.draft_id : null, draft_revision: 'b'.repeat(64) }),
    history: async () => ({ entries: [], next_cursor: null }), receipt: async () => itemReceipt,
    readHistory: async () => { throw new Error('unused') }, readDraft: async () => { throw new Error('unused') },
    legacyDraft: async () => ({ catalog_key: 'herb_item', document_json: itemRaw }),
  }
  return { service, pending }
}
describe('ItemEditor with actual state controller', () => {
  it('keeps the published baseline when the saved draft URL arrives after publication', async () => {
    const { service, pending } = fixture()
    const readDraft = vi.fn(service.readDraft)
    service.readDraft = readDraft
    let saved: DraftRef | null = null
    const navigate = (_key: string, draft: DraftRef | null) => { if (draft) saved = draft }
    const props = { catalogKey: 'herb_item', service, pendingStore: pending, onNavigate: navigate }
    const { rerender } = render(<ItemEditor {...props} />)
    fireEvent.change(await screen.findByLabelText('Nom'), { target: { value: 'Publié' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }))
    await screen.findByText('Brouillon enregistré.')
    await waitFor(() => expect(saved).not.toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publier sur disque' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publier sur disque' }))
    await screen.findByText('Publié sur disque. Le chargement en jeu est une étape distincte.')
    rerender(<ItemEditor {...props} initialDraft={{ id: saved!.id, revision: saved!.revision }} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dupliquer la version publiée' })).toBeEnabled())
    expect(readDraft).not.toHaveBeenCalled()
    expect(screen.getByText('c'.repeat(64))).toBeVisible()
  })
  it('edits a name through draft and publication while preserving an unknown uint64', async () => {
    const { service, pending } = fixture()
    render(<ItemEditor catalogKey="herb_item" service={service} pendingStore={pending} />)
    const name = await screen.findByLabelText('Nom')
    fireEvent.change(name, { target: { value: 'Herbe modifiée' } })
    fireEvent.click(screen.getByRole('button', { name: 'JSON avancé' }))
    expect((screen.getByLabelText('Document JSON') as HTMLTextAreaElement).value).toContain('18446744073709551615')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }))
    await screen.findByText('Brouillon enregistré.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publier sur disque' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publier sur disque' }))
    await screen.findByText('Publié sur disque. Le chargement en jeu est une étape distincte.')
    expect((screen.getByLabelText('Document JSON') as HTMLTextAreaElement).value).toContain('Herbe modifiée')
  })
  it('never announces a save after an unknown network outcome', async () => {
    const { service, pending } = fixture()
    service.command = async () => { throw new Error('Connexion interrompue') }
    render(<ItemEditor catalogKey="herb_item" service={service} pendingStore={pending} />)
    fireEvent.change(await screen.findByLabelText('Nom'), { target: { value: 'Travail' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }))
    await screen.findByRole('button', { name: 'Vérifier le reçu' })
    expect(screen.queryByText('Brouillon enregistré.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Publier sur disque' })).toBeDisabled()
  })
})
