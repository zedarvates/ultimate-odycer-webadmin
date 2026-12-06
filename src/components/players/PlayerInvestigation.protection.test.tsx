import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SnackbarProvider } from 'notistack'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayerInvestigation from './PlayerInvestigation'

const api = vi.hoisted(() => ({ getPlayer: vi.fn(), getAuditLogs: vi.fn(), getPlayerSanctions: vi.fn(), getGdprStatus: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: api }))
const clients: QueryClient[] = []
beforeEach(() => {
  vi.resetAllMocks()
  api.getPlayer.mockImplementation(async (id: number) => ({ id, username: `Compte ${id}`, level: 1, is_online: false }))
  api.getAuditLogs.mockResolvedValue({ logs: [], total: 0 })
  api.getPlayerSanctions.mockResolvedValue({ sanctions: [] })
  api.getGdprStatus.mockImplementation(async (id: number) => ({ user_id: id, deletion_status: 'none' }))
})
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()) })
function search(id: string) {
  const input = screen.getByRole('textbox', { name: 'Player ID (numérique)' })
  fireEvent.change(input, { target: { value: id } })
  fireEvent.keyDown(input, { key: 'Enter' })
}
function open(id = '2') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  render(<QueryClientProvider client={client}><SnackbarProvider><PlayerInvestigation /></SnackbarProvider></QueryClientProvider>)
  search(id)
  return client
}

describe('Time Machine protected read states', () => {
  it('never turns failed sanctions and GDPR requests into zero or absence claims', async () => {
    api.getPlayerSanctions.mockRejectedValue(new Error('HTTP 500'))
    api.getGdprStatus.mockRejectedValue(new Error('HTTP 503'))
    open()
    expect(await screen.findByText(/Historique des sanctions indisponible/)).toBeInTheDocument()
    expect(await screen.findByText(/Statut RGPD indisponible/)).toBeInTheDocument()
    expect(screen.getByText('Score indisponible')).toBeInTheDocument()
    expect(screen.queryByText('Score: 0')).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucune sanction enregistrée/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucune demande d’effacement enregistrée/)).not.toBeInTheDocument()
  })

  it('shows zero only after a successful empty sanctions response', async () => {
    open()
    expect(await screen.findByText(/Aucune sanction enregistrée/)).toBeInTheDocument()
    expect(await screen.findByText('Score: 0')).toBeInTheDocument()
    expect(await screen.findByText(/Aucune demande d’effacement enregistrée/)).toBeInTheDocument()
  })

  it('keeps the index unknown while sanctions are still pending', async () => {
    api.getPlayerSanctions.mockReturnValue(new Promise(() => {}))
    open()
    expect(await screen.findByText('Compte 2')).toBeInTheDocument()
    expect(screen.getByText('Score indisponible')).toBeInTheDocument()
    expect(screen.queryByText(/Aucune sanction enregistrée/)).not.toBeInTheDocument()
  })

  it('calculates the index only from the loaded sanction events', async () => {
    api.getPlayerSanctions.mockResolvedValue({ sanctions: [
      { id: 1, timestamp: '2026-10-11T00:00:00Z', action: 'ban', details: 'Recorded ban' },
      { id: 2, timestamp: '2026-10-11T01:00:00Z', action: 'mute', details: 'Recorded mute' },
    ] })
    open()
    expect(await screen.findByText('Score: 4')).toBeInTheDocument()
    expect(screen.getByText('Bans enregistrés: 1 | Mutes enregistrés: 1')).toBeInTheDocument()
  })

  it('revokes a cached zero when revalidation fails', async () => {
    const client = open()
    expect(await screen.findByText('Score: 0')).toBeInTheDocument()
    api.getPlayerSanctions.mockRejectedValue(new Error('HTTP 503'))
    await act(async () => { await client.invalidateQueries({ queryKey: ['investigateSanctions', 2] }) })
    expect(await screen.findByText(/Historique des sanctions indisponible/)).toBeInTheDocument()
    expect(screen.queryByText('Score: 0')).not.toBeInTheDocument()
  })

  it('distinguishes an activity failure from a successful empty timeline', async () => {
    api.getAuditLogs.mockRejectedValue(new Error('HTTP 503'))
    open()
    expect(await screen.findByText(/historique d’activité.*indisponible/i)).toBeInTheDocument()
    expect(screen.queryByText(/Aucun événement dans l’historique/)).not.toBeInTheDocument()
  })

  it('does not present example inventory objects as the selected account inventory', async () => {
    open()
    expect(await screen.findByText('Compte 2')).toBeInTheDocument()
    expect(screen.getByText(/inventaire réel.*pas exposé/i)).toBeInTheDocument()
    expect(screen.queryByText('Épée en Aether Trempée')).not.toBeInTheDocument()
  })

  it('does not turn unknown online state into offline', async () => {
    api.getPlayer.mockResolvedValue({ id: 2, username: 'Compte 2', level: 1 })
    open()
    expect(await screen.findByText('Statut de connexion indisponible')).toBeInTheDocument()
    expect(screen.queryByText('Hors ligne')).not.toBeInTheDocument()
  })

  it.each(['2garbage', '1e2', '0', '9007199254740993'])('refuses ambiguous or unsafe account input %s', async id => {
    open(id)
    expect(await screen.findByText(/ID de joueur valide/)).toBeInTheDocument()
    expect(screen.queryByText(/^Compte /)).not.toBeInTheDocument()
  })

  it('does not expose another identity or moderation controls for a mismatched cached player', async () => {
    api.getPlayer.mockResolvedValue({ id: 9, username: 'Other account', level: 1 })
    open()
    expect(await screen.findByText(/Fiche du compte indisponible/)).toBeInTheDocument()
    expect(screen.queryByText('Other account')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bannir' })).not.toBeInTheDocument()
  })
})
