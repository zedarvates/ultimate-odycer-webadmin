import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RankingEntry } from '../../types/api'

const api = vi.hoisted(() => ({ getRankingCategories: vi.fn(), getRankingList: vi.fn() }))
vi.mock('../../services/api', () => ({ default: api }))
import RankingManager from './RankingManager'

const clients: QueryClient[] = []
const categories = [{ id: 'level', name: 'Niveau' }, { id: 'gold', name: 'Richesse' }]
const levelEntry: RankingEntry = { id: 42, rank: 1, name: 'Senda', value: 0, level: 0 }
const goldEntry: RankingEntry = { id: 43, rank: 1, name: 'Mira', value: 120 }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  render(<QueryClientProvider client={client}><RankingManager /></QueryClientProvider>)
  return client
}

beforeEach(() => {
  vi.resetAllMocks()
  api.getRankingCategories.mockResolvedValue(categories)
  api.getRankingList.mockResolvedValue([levelEntry])
})
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()) })

describe('ranking read states', () => {
  it('reports unavailable categories and allows retry without showing an empty ranking', async () => {
    api.getRankingCategories.mockRejectedValueOnce(new Error('HTTP 403'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Catégories de classement indisponibles/i)
    expect(screen.queryByText(/Aucun joueur|Aucune donnée/)).not.toBeInTheDocument()
    expect(api.getRankingList).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer les catégories/i }))
    expect(await screen.findByText('Senda')).toBeInTheDocument()
  })

  it('distinguishes loading categories from a confirmed absence of categories', async () => {
    const pending = deferred<typeof categories>()
    api.getRankingCategories.mockReturnValueOnce(pending.promise)
    show()
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement des catégories/i)
    expect(screen.queryByText(/Aucune catégorie/)).not.toBeInTheDocument()
    await act(async () => pending.resolve([]))
    expect(await screen.findByText('Aucune catégorie de classement disponible.')).toBeInTheDocument()
    expect(api.getRankingList).not.toHaveBeenCalled()
  })

  it('shows only the real native row and preserves zero values with unknown metadata', async () => {
    show()
    expect(await screen.findByText('Senda')).toBeInTheDocument()
    expect(screen.getByText('Niv. 0')).toBeInTheDocument()
    expect(screen.getByText('Classe indisponible')).toBeInTheDocument()
    expect(screen.queryByText('Aventurier')).not.toBeInTheDocument()
    expect(screen.queryByText(/AetherKnight|ShadowMage|ValkyriePrime/)).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '0' })).toBeInTheDocument()
  })

  it('shows a confirmed empty array as an empty ranking', async () => {
    api.getRankingList.mockResolvedValueOnce([])
    show()
    expect(await screen.findByText('Aucun joueur dans ce classement.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports a failed list without presenting it as an empty ranking', async () => {
    api.getRankingList.mockRejectedValueOnce(new Error('HTTP 503'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Lecture du classement indisponible/i)
    expect(screen.queryByText(/Aucun joueur|Aucune donnée/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer le classement/i }))
    expect(await screen.findByText('Senda')).toBeInTheDocument()
  })

  it('hides cached rows when their revalidation fails', async () => {
    show()
    await screen.findByText('Senda')
    api.getRankingList.mockRejectedValueOnce(new Error('HTTP 503'))
    fireEvent.click(screen.getByRole('button', { name: /Actualiser le classement/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Lecture du classement indisponible/i)
    expect(screen.queryByText('Senda')).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucun joueur|Aucune donnée/)).not.toBeInTheDocument()
  })

  it('does not display the previous category while the selected category loads', async () => {
    const pending = deferred<RankingEntry[]>()
    show()
    await screen.findByText('Senda')
    api.getRankingList.mockReturnValueOnce(pending.promise)
    fireEvent.click(screen.getByRole('tab', { name: 'Richesse' }))
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement du classement/i)
    expect(screen.queryByText('Senda')).not.toBeInTheDocument()
    await act(async () => pending.resolve([goldEntry]))
    expect(await screen.findByText('Mira')).toBeInTheDocument()
  })

  it('keeps a late response from overwriting the selected category', async () => {
    const old = deferred<RankingEntry[]>()
    api.getRankingList.mockImplementation((category: string) => category === 'level' ? old.promise : Promise.resolve([goldEntry]))
    show()
    await waitFor(() => expect(api.getRankingList).toHaveBeenCalledWith('level'))
    fireEvent.click(screen.getByRole('tab', { name: 'Richesse' }))
    expect(await screen.findByText('Mira')).toBeInTheDocument()
    await act(async () => old.resolve([levelEntry]))
    expect(screen.getByRole('tab', { name: 'Richesse' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Mira')).toBeInTheDocument()
    expect(screen.queryByText('Senda')).not.toBeInTheDocument()
  })
})
