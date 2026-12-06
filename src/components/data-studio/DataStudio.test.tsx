import { fireEvent, render as baseRender, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import DataStudio from './DataStudio'
import { studioCatalog, studioPage } from '../../test/dataStudioFixtures'
import type { DataStudioService, Page } from '../../types/dataStudio'
import type { ItemEditorService } from '../../types/itemEditor'
import { itemCapabilities, itemRaw, itemReceipt, itemSnapshot } from '../../test/itemEditorFixtures'
function render(element: ReactElement) { return baseRender(<MemoryRouter>{element}</MemoryRouter>) }
describe('DataStudio real service boundary', () => {
  it('opens an item by its catalog key while preserving its distinct game identity', async () => {
    let opened = ''
    const service: DataStudioService = { catalog: async () => studioCatalog, read: async () => studioPage('templates:item', [
      { key: { id: 'herb_item' }, revision: 'a'.repeat(64), cells: { id: { type: 'text', value: 'herb_item' }, document: { type: 'json', value: itemRaw } } },
    ]) }
    const itemService: ItemEditorService = { capabilities: async () => itemCapabilities, open: async key => { opened = key; return itemSnapshot },
      validate: async () => ({ valid: true, document_sha256: 'a'.repeat(64), errors: [], warnings: [], fields: itemSnapshot.fields }),
      command: async () => itemReceipt, history: async () => ({ entries: [], next_cursor: null }), receipt: async () => itemReceipt,
      readDraft: async () => { throw new Error('unused') }, readHistory: async () => { throw new Error('unused') },
      legacyDraft: async () => ({ catalog_key: 'herb_item', document_json: itemRaw }) }
    render(<DataStudio service={service} itemService={itemService} />)
    await screen.findByRole('button', { name: 'Objets' })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir l’objet' }))
    await screen.findByRole('heading', { name: "Éditeur d'objet" })
    expect(opened).toBe('herb_item')
    expect(screen.getByText(/Identifiant en jeu : herb/)).toBeInTheDocument()
  })
  it('rejects a row key that points to a different identity from the displayed value', async () => {
    const service: DataStudioService = { catalog: async () => studioCatalog, read: async () => studioPage('templates:item', [
      { key: { id: 'different' }, revision: null, cells: { id: { type: 'text', value: 'shown' }, document: { type: 'json', value: '{}' } } },
    ]) }
    render(<DataStudio service={service} />)
    await screen.findByRole('button', { name: 'Objets' })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await screen.findByText('Identité de ligne incohérente')
    expect(screen.queryByRole('cell', { name: 'shown' })).toBeNull()
  })
  it('shows all three surfaces and exact JSON text without executing HTML', async () => {
    const service: DataStudioService = { catalog: async () => studioCatalog, read: async r => studioPage(r.resource_id, [{ key: { id: 'probe' }, revision: null,
      cells: { id: { type: 'text', value: 'probe' }, document: { type: 'json', value: '{"key":18446744073709551615,"html":"<img src=x onerror=alert(1)>"}' } } }]) }
    const { container } = render(<DataStudio service={service} />)
    await screen.findByRole('button', { name: 'Objets' })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await screen.findByText(/18446744073709551615/)
    expect(screen.getByRole('tab', { name: 'Joueurs et comptes' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Bases de données' })).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })
  it('keeps the selected character when an earlier request finishes late', async () => {
    let older: ((page: Page) => void) | undefined
    const service: DataStudioService = { catalog: async () => studioCatalog, read: async r => {
      const character = r.filters.find(f => f.field === 'id')?.value.value
      if (character === '42') return new Promise(resolve => { older = resolve })
      return studioPage(r.resource_id, [{ key: { id: '44' }, revision: null, cells: { id: { type: 'int64', value: '44' }, name: { type: 'text', value: 'Current Hero' } } }])
    } }
    render(<DataStudio service={service} />)
    await screen.findByRole('button', { name: 'Objets' })
    fireEvent.click(screen.getByRole('tab', { name: 'Joueurs et comptes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Personnages' }))
    fireEvent.change(screen.getByLabelText('Compte'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Personnage'), { target: { value: '42' } })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await waitFor(() => expect(older).toBeDefined())
    fireEvent.change(screen.getByLabelText('Compte'), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText('Personnage'), { target: { value: '44' } })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await screen.findByText('Current Hero')
    older!(studioPage('players:characters', [{ key: { id: '42' }, revision: null, cells: { id: { type: 'int64', value: '42' }, name: { type: 'text', value: 'Stale Hero' } } }]))
    await waitFor(() => expect(screen.queryByText('Stale Hero')).toBeNull())
    expect(screen.getByText('Current Hero')).toBeInTheDocument()
  })
  it('shows backend failure and refuses a different resource or schema', async () => {
    let mode = 0
    const service: DataStudioService = { catalog: async () => studioCatalog, read: async r => {
      if (mode++ === 0) throw new Error('Backend indisponible')
      return { ...studioPage(r.resource_id), schema_hash: 'b'.repeat(64) }
    } }
    render(<DataStudio service={service} />)
    await screen.findByRole('button', { name: 'Objets' })
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await screen.findByText('Backend indisponible')
    fireEvent.click(screen.getByRole('button', { name: 'Charger' }))
    await screen.findByText(/schéma.*changé/i)
  })
})
