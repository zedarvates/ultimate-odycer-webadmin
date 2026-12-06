import type { ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ticket } from '../types/api'

const api = vi.hoisted(() => ({
  getTickets: vi.fn(), getTicket: vi.fn(), commentOnTicket: vi.fn(),
  resolveTicket: vi.fn(), getSupportAiDraft: vi.fn(),
}))
vi.mock('../services/api', () => ({ apiService: api }))

import LiveEntityInspectorTab from './world/LiveEntityInspectorTab'
import FirewallSecurityControlTab from './security/FirewallSecurityControlTab'
import GmTicketQueueTab from './assistance/GmTicketQueueTab'

const clients: QueryClient[] = []
const ticket: Ticket = {
  id: 42, player_username: 'JoueurServeur', category: 'support',
  subject: 'Dossier enregistré', description: 'Objet à retrouver',
  status: 'open', priority: 'high', created_at: 1792210000,
}

function show(element: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  clients.push(client)
  return render(<MemoryRouter><QueryClientProvider client={client}>{element}</QueryClientProvider></MemoryRouter>)
}

beforeEach(() => {
  vi.resetAllMocks()
  api.getTickets.mockResolvedValue([ticket])
  api.getTicket.mockResolvedValue({ ...ticket, comments: [] })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 501 }))
})

afterEach(() => {
  cleanup()
  clients.splice(0).forEach(client => client.clear())
  vi.unstubAllGlobals()
})

describe('canonical administration operations', () => {
  it('keeps inspection and mutation unavailable without inventing authoritative entity data', async () => {
    show(<LiveEntityInspectorTab />)
    await act(async () => {})
    expect(screen.getByRole('alert')).toHaveTextContent(/indisponible/i)
    expect(screen.getByRole('button', { name: /Inspecter/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Modifier/i })).toBeDisabled()
    expect(screen.queryByText(/GameMaster_Avatar|15000|Aucune entité sélectionnée/)).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not claim firewall metrics or export rules without an operating-system integration', async () => {
    show(<FirewallSecurityControlTab />)
    await act(async () => {})
    expect(screen.getByRole('alert')).toHaveTextContent(/indisponible/i)
    expect(screen.getByText(/Statut du pare-feu : indisponible/i)).toBeInTheDocument()
    for (const name of [/^Bannir/i, /^Débannir/i, /Export Linux/i, /Export Windows/i]) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    expect(screen.queryByText(/142 Paquets|192\.168\.1\.99|10\.0\.0\.12|Actif 🟢/)).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /OdycerGuard/i })).toHaveAttribute('href', '/security/guard')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('uses persisted support dossiers in the GM route and suspends unsupported commands', async () => {
    show(<GmTicketQueueTab />)
    expect(await screen.findByRole('button', { name: 'Ouvrir le dossier #42' })).toBeInTheDocument()
    expect(api.getTickets).toHaveBeenCalledOnce()
    expect(screen.getByText('#42 - Dossier enregistré')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Attribuer au GM/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Téléporter/i })).toBeDisabled()
    expect(screen.queryByText(/Aion_Player_1|Voxel_Explorer|GM_Odycer/)).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows a support read failure without manufacturing tickets or an empty queue', async () => {
    api.getTickets.mockRejectedValue(new Error('Service unavailable'))
    show(<GmTicketQueueTab />)
    expect(await screen.findByText(/Registre des tickets indisponible/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ouvrir le dossier/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucun dossier|Aion_Player_1|Voxel_Explorer/)).not.toBeInTheDocument()
    expect(api.commentOnTicket).not.toHaveBeenCalled()
    expect(api.resolveTicket).not.toHaveBeenCalled()
  })

  it('retains the reply when the server refuses it through the GM route', async () => {
    api.commentOnTicket.mockRejectedValue(new Error('Forbidden'))
    show(<GmTicketQueueTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #42' }))
    const input = await screen.findByLabelText("Réponse de l'équipe")
    await waitFor(() => expect(input).toBeEnabled())
    fireEvent.change(input, { target: { value: 'Réponse conservée' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la réponse' }))
    expect(await screen.findByText(/L’action n’a pas été confirmée/)).toBeInTheDocument()
    expect(api.commentOnTicket).toHaveBeenCalledWith(42, 'Réponse conservée')
    expect(input).toHaveValue('Réponse conservée')
  })

  it('waits for server confirmation before presenting a GM dossier as resolved', async () => {
    let confirm!: () => void
    api.resolveTicket.mockImplementation(() => new Promise<void>(resolve => { confirm = resolve }))
    show(<GmTicketQueueTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #42' }))
    const reason = await screen.findByLabelText('Motif de résolution')
    await waitFor(() => expect(reason).toBeEnabled())
    fireEvent.change(reason, { target: { value: 'Objet retrouvé' } })
    fireEvent.click(screen.getByRole('button', { name: 'Marquer résolu' }))
    await waitFor(() => expect(api.resolveTicket).toHaveBeenCalledWith(42, 'Objet retrouvé'))
    expect(screen.queryByText('Résolution : Objet retrouvé')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marquer résolu' })).toBeDisabled()
    api.getTicket.mockResolvedValue({
      ...ticket, status: 'resolved', comments: [
        { id: 7, author_username: 'Modérateur', content: 'Résolution : Objet retrouvé', created_at: 1792210100 },
      ],
    })
    api.getTickets.mockResolvedValue([{ ...ticket, status: 'resolved' }])
    await act(async () => confirm())
    expect(await screen.findByText('Résolution : Objet retrouvé')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marquer résolu' })).toBeDisabled()
    expect(api.getTicket).toHaveBeenCalledTimes(2)
  })
})
