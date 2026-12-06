import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
const api = vi.hoisted(() => ({ getSupportCrm: vi.fn(), supportCrmAction: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: api }))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 42 }, hasPermission: () => false }) }))
import SupportOperations from './SupportOperations'
const snapshot = {
  tickets: [{ id: 12, player_id: 7, player_username: 'Alice', subject: 'Objet perdu', description: 'Description fixture', status: 'open', priority: 'high', category: 'support', assigned_to: 42, next_action: 'Inspecter', next_followup_at: null, incident_id: null, revision: 3 }],
  staff: [{ id: 42, username: 'Modérateur', role: 'moderator' }], accounts: [{ id: 7, username: 'Alice' }], characters: [{ id: 100, player_id: 7, name: 'Hero fixture', level: 5 }], notes: [], events: [], incidents: [],
  compensations: [{ id: 1, ticket_id: 12, player_id: 7, requested_by: 42, amount: 100, reason: 'Panne', evidence: 'Trace 123', state: 'pending', decided_by: null, decision_reason: null, ledger_id: null }],
}
function setup() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SupportOperations /></QueryClientProvider>) }
describe('team CRM operations', () => {
  beforeEach(() => { vi.resetAllMocks(); api.getSupportCrm.mockResolvedValue(snapshot); api.supportCrmAction.mockResolvedValue({ status: 'saved' }) })
  it('sends a private note with current revision and exposes stable account characters', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /#12 — Objet perdu/ }))
    expect(screen.getByText('Personnage #100 — Hero fixture, niveau 5')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nouvelle note interne'), { target: { value: 'Note privée' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter la note interne' }))
    await waitFor(() => expect(api.supportCrmAction).toHaveBeenCalledWith({ action: 'note', ticket_id: 12, expected_revision: 3, content: 'Note privée' }))
  })
  it('does not let the requester approve and sends a bounded compensation request with key', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /#12 — Objet perdu/ }))
    fireEvent.change(screen.getByLabelText('Motif de décision du responsable'), { target: { value: 'Validé' } })
    expect(screen.getByRole('button', { name: 'Approuver #1' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Montant de la compensation'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Motif de compensation'), { target: { value: 'Panne' } })
    fireEvent.change(screen.getByLabelText('Preuves de la demande'), { target: { value: 'Trace fixture' } })
    fireEvent.click(screen.getByRole('button', { name: 'Demander la compensation' }))
    await waitFor(() => expect(api.supportCrmAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'compensation_request', amount: 100, request_key: expect.any(String) })))
  })
  it('fails closed when the team registry is unavailable', async () => {
    api.getSupportCrm.mockRejectedValue(new Error('Offline'))
    setup()
    expect(await screen.findByText('Organisation du support indisponible.')).toBeInTheDocument()
    expect(screen.queryByText('Ajouter la note interne')).not.toBeInTheDocument()
  })
})
