import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ get: vi.fn(), send: vi.fn(), admin: true }))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 5, username: 'admin', role: mocks.admin ? 'admin' : 'viewer' }, hasPermission: () => mocks.admin }) }))
vi.mock('../../services/ownedServices', async original => ({ ...await original<typeof import('../../services/ownedServices')>(), getOwnedServices: mocks.get, submitOwnedService: mocks.send }))
import OwnedServicesPanel from './OwnedServicesPanel'
import { INTENT_KEY } from '../../services/ownedServices'
const instance = 'a'.repeat(32)
const stored = { instance, request_id: 'b'.repeat(32), service: 'login', action: 'restart', confirmed: true, staff_id: 5 }
let state: { available: true; instance: string; closing: boolean; services: { id: string; state: string; generation: number }[]; jobs: Record<string, unknown>[] }
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OwnedServicesPanel /></QueryClientProvider>)
beforeEach(() => {
  vi.clearAllMocks(); sessionStorage.clear(); mocks.admin = true
  state = { available: true, instance, closing: false, services: ['game', 'login', 'webadmin'].map(id => ({ id, state: 'running', generation: 1 })), jobs: [] }
  mocks.get.mockImplementation(async () => ({ ...state }))
  mocks.send.mockImplementation(async item => { const job = { ...item, actor_id: 5, status: 'queued' }; state.jobs = [job]; return job })
})
afterEach(() => cleanup())
describe('owned services UI confirmations and durable operation identity', () => {
  it('shows real service state but gives viewers no executable controls', async () => {
    mocks.admin = false; mount()
    expect(await screen.findByText('Serveur de jeu')).toBeVisible()
    for (const button of screen.getAllByRole('button', { name: /^(Démarrer|Arrêter|Redémarrer)$/ })) expect(button).toBeDisabled()
    expect(mocks.send).not.toHaveBeenCalled()
  })
  it('requires confirmation and waits for the final job instead of calling 202 a success', async () => {
    const user = userEvent.setup(); mount()
    await user.click((await screen.findAllByRole('button', { name: 'Redémarrer' }))[1])
    expect(mocks.send).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Annuler' })); expect(mocks.send).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getAllByRole('button', { name: 'Redémarrer' })[1])
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByText(/Demande enregistrée ; résultat en attente/)).toBeVisible()
    expect(sessionStorage.getItem(INTENT_KEY)).not.toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    state.jobs = state.jobs.map(job => ({ ...job, status: 'completed' }))
    await user.click(screen.getByRole('button', { name: 'Actualiser les services' }))
    expect(await screen.findByText(/Action terminée et confirmée/)).toBeVisible()
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull()
  })
  it('preserves the request id after a lost reply and never retries without an explicit click', async () => {
    mocks.send.mockRejectedValueOnce(new Error('Connection lost'))
    const user = userEvent.setup(); mount()
    await user.click((await screen.findAllByRole('button', { name: 'Redémarrer' }))[1])
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByText(/Réponse indisponible ou invalide/)).toBeVisible()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mocks.send).toHaveBeenCalledTimes(1)
    const initial = mocks.send.mock.calls[0][0]
    await user.click(screen.getByRole('button', { name: 'Reprendre la même demande' }))
    await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(2))
    expect(mocks.send.mock.calls[1][0]).toEqual(initial)
  })
  it.each([{ instance: 'c'.repeat(32) }, { staff_id: 8 }])('never replays an intent from another installation or actor: %j', async changed => {
    sessionStorage.setItem(INTENT_KEY, JSON.stringify({ ...stored, ...changed })); mount()
    expect(await screen.findByText(/Installation ou session différente/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Reprendre la même demande' })).toBeNull()
    expect(mocks.send).not.toHaveBeenCalled()
  })
  it('does not resend a pending request on page reload', async () => {
    sessionStorage.setItem(INTENT_KEY, JSON.stringify(stored)); mount()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reprendre la même demande' })).toBeEnabled())
    expect(mocks.send).not.toHaveBeenCalled()
  })
})
