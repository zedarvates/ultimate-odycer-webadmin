import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ticket } from '../../types/api'

const api = vi.hoisted(() => ({ getTickets: vi.fn(), getTicket: vi.fn(), commentOnTicket: vi.fn(), resolveTicket: vi.fn(), getSupportAiDraft: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: api }))
vi.mock('./ServerAddonsHub', () => ({ default: () => <div>Addons</div> }))
vi.mock('./FeedbackInbox', () => ({ default: () => <div>Feedback</div> }))
import SupportTickets from './SupportTickets'

const first: Ticket = { id: 12, player_username: 'Alice', category: 'support', subject: 'Objet perdu', description: 'Déconnexion pendant un échange', status: 'open', priority: 'high', created_at: 1791880000 }
const second: Ticket = { ...first, id: 13, subject: 'Ancienne demande', status: 'resolved', priority: 'low' }
const third: Ticket = { ...first, id: 14, player_username: 'Bob', subject: 'Zone inaccessible', priority: 'urgent' }

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(<QueryClientProvider client={client}><SupportTickets /></QueryClientProvider>)
}

describe('support CRM dossiers', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.getTickets.mockResolvedValue([first, second, third])
    api.getTicket.mockImplementation(async (id: number) => ({ ...[first, second, third].find((t) => t.id === id)!, comments: [{ id: 1, author_username: 'Modérateur', content: 'Échange retrouvé côté serveur', created_at: 1791881000 }] }))
    api.commentOnTicket.mockResolvedValue({ status: 'in_progress' })
    api.resolveTicket.mockResolvedValue({ status: 'resolved' })
  })

  it('searches players and combines status and priority filters', async () => {
    setup()
    await screen.findByRole('button', { name: 'Ouvrir le dossier #12' })
    fireEvent.change(screen.getByLabelText('Rechercher un dossier'), { target: { value: 'alice' } })
    expect(screen.queryByRole('button', { name: 'Ouvrir le dossier #14' })).not.toBeInTheDocument()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Statut' }))
    fireEvent.click(screen.getByRole('option', { name: 'Ouvert' }))
    expect(screen.queryByRole('button', { name: 'Ouvrir le dossier #13' })).not.toBeInTheDocument()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Priorité' }))
    fireEvent.click(screen.getByRole('option', { name: 'Basse' }))
    expect(screen.getByText('Aucun dossier ne correspond aux filtres.')).toBeInTheDocument()
  })

  it('loads real detail history and links only the same player dossiers', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    expect(await screen.findByText('Échange retrouvé côté serveur')).toBeInTheDocument()
    expect(api.getTicket).toHaveBeenCalledWith(12)
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByLabelText("Réponse de l'équipe"), { target: { value: 'Brouillon Alice' } })
    expect(dialog.queryByRole('button', { name: /Zone inaccessible/ })).not.toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: '#13 — Ancienne demande' }))
    await waitFor(() => expect(api.getTicket).toHaveBeenCalledWith(13))
    await waitFor(() => expect(dialog.getByLabelText("Réponse de l'équipe")).toHaveValue(''))
    expect(dialog.getByRole('button', { name: 'Envoyer la réponse' })).toBeDisabled()
  })

  it('suspends writes if the detail API fails, even when the list loaded', async () => {
    api.getTicket.mockRejectedValue(new Error('Not found'))
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    expect(await screen.findByText('Dossier indisponible. Les actions sont suspendues.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Envoyer la réponse' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Marquer résolu' })).toBeDisabled()
  })

  it('requires a resolution reason and reloads the persisted terminal state', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    await screen.findByText('Échange retrouvé côté serveur')
    const resolve = screen.getByRole('button', { name: 'Marquer résolu' })
    expect(resolve).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Motif de résolution'), { target: { value: '  Objet retrouvé  ' } })
    api.getTicket.mockResolvedValue({ ...first, status: 'resolved', comments: [{ id: 2, author_username: 'Modérateur', content: 'Résolution : Objet retrouvé', created_at: 1791882000 }] })
    fireEvent.click(resolve)
    await waitFor(() => expect(api.resolveTicket).toHaveBeenCalledWith(12, 'Objet retrouvé'))
    expect(await screen.findByText('Résolution : Objet retrouvé')).toBeInTheDocument()
    expect(resolve).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Envoyer la réponse' })).toBeDisabled()
  })

  it('keeps a failed reply draft and does not claim it was sent', async () => {
    api.commentOnTicket.mockRejectedValue(new Error('Forbidden'))
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    await screen.findByText('Échange retrouvé côté serveur')
    const input = screen.getByLabelText("Réponse de l'équipe")
    fireEvent.change(input, { target: { value: 'Réponse à conserver' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la réponse' }))
    expect(await screen.findByText(/L’action n’a pas été confirmée/)).toBeInTheDocument()
    expect(input).toHaveValue('Réponse à conserver')
  })

  it('refreshes the discussion after a successful reply', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    await screen.findByText('Échange retrouvé côté serveur')
    const input = screen.getByLabelText("Réponse de l'équipe")
    fireEvent.change(input, { target: { value: 'Votre objet est retrouvé' } })
    api.getTicket.mockResolvedValue({ ...first, status: 'in_progress', comments: [{ id: 2, author_username: 'Modérateur', content: 'Votre objet est retrouvé', created_at: 1791882000 }] })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la réponse' }))
    await waitFor(() => expect(api.commentOnTicket).toHaveBeenCalledWith(12, 'Votre objet est retrouvé'))
    expect(await screen.findByText('Votre objet est retrouvé')).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('keeps a local AI proposal separate until the human chooses to use it', async () => {
    api.getSupportAiDraft.mockResolvedValue({ available: true, source: 'local_llm', summary: 'Objet perdu après déconnexion', suggested_category: 'support', draft_reply: 'Merci de préciser le personnage concerné.' })
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    await screen.findByText('Échange retrouvé côté serveur')
    fireEvent.click(screen.getByRole('button', { name: 'Préparer avec l’assistant local' }))
    await screen.findByText('Objet perdu après déconnexion')
    expect(screen.getByLabelText("Réponse de l'équipe")).toHaveValue('')
    expect(api.commentOnTicket).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Utiliser ce brouillon' }))
    expect(screen.getByLabelText("Réponse de l'équipe")).toHaveValue('Merci de préciser le personnage concerné.')
    expect(api.commentOnTicket).not.toHaveBeenCalled()
  })

  it('shows local assistant unavailability without inventing a reply', async () => {
    api.getSupportAiDraft.mockResolvedValue({ available: false, source: 'unavailable', reason: 'Assistant local indisponible' })
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier #12' }))
    await screen.findByText('Échange retrouvé côté serveur')
    fireEvent.click(screen.getByRole('button', { name: 'Préparer avec l’assistant local' }))
    await screen.findByText('Assistant local indisponible')
    expect(screen.getByLabelText("Réponse de l'équipe")).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Utiliser ce brouillon' })).not.toBeInTheDocument()
  })
})
