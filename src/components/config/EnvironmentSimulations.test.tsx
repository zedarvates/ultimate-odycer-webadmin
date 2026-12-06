import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EnvironmentSimulations from './EnvironmentSimulations'
import { environmentSimulations, parseEnvironmentCatalog, parseEnvironmentConfig, parseEnvironmentList } from '../../services/environmentSimulations'
import { environmentCatalogFixture as catalog, environmentConfigFixture as config,
  environmentListFixture as list } from '../../test/environmentSimulationsFixtures'

const auth = vi.hoisted(() => ({ admin: true, id: 42 }))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: auth.id, role: auth.admin ? 'admin' : 'viewer' }, hasPermission: () => auth.admin }) }))
vi.mock('../../services/environmentSimulations', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/environmentSimulations')>(),
  environmentSimulations: { load: vi.fn(), list: vi.fn(), validate: vi.fn(), save: vi.fn(), start: vi.fn(), command: vi.fn(), status: vi.fn() },
}))
const loaded = () => ({ catalog: parseEnvironmentCatalog(catalog), config: parseEnvironmentConfig(config), page: parseEnvironmentList(list) })
const receipt = (requestId: string) => ({ state: 'queued' as const, request_id: requestId })
beforeEach(() => {
  auth.admin = true
  auth.id = 42
  vi.resetAllMocks()
  vi.mocked(environmentSimulations.load).mockResolvedValue(loaded())
  vi.mocked(environmentSimulations.validate).mockResolvedValue({ valid: true, revision_matches: true })
  vi.mocked(environmentSimulations.save).mockImplementation(async value => receipt(value.request_id))
  vi.mocked(environmentSimulations.start).mockImplementation(async value => receipt(value.request_id))
  vi.mocked(environmentSimulations.command).mockImplementation(async value => receipt(value.request_id))
})

describe('Environment administration controls', () => {
  it('never invents settings or enables commands when no server is available', async () => {
    vi.mocked(environmentSimulations.load).mockRejectedValue(new Error('404'))
    render(<EnvironmentSimulations />)
    expect(await screen.findByText(/Serveur indisponible/)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Effets visuels' })).not.toBeInTheDocument()
    expect(environmentSimulations.save).not.toHaveBeenCalled()
  })
  it('keeps mutation controls and physical mode disabled without readiness', async () => {
    vi.mocked(environmentSimulations.load).mockResolvedValue({ ...loaded(), catalog: { ...loaded().catalog, visual_ready: false, reason: 'RuntimeNotReady' } })
    render(<EnvironmentSimulations />)
    expect(await screen.findByRole('switch', { name: 'Effets visuels' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Destruction physique' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Destruction physique' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Demarrer|Démarrer/ })).toBeDisabled()
  })
  it('requires validation and shows configured versus active state while a save is queued', async () => {
    const user = userEvent.setup()
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('switch', { name: 'Effets visuels' }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.dblClick(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/En attente d'application/)).toBeInTheDocument()
    expect(environmentSimulations.save).toHaveBeenCalledTimes(1)
    const sent = vi.mocked(environmentSimulations.save).mock.calls[0][0]
    expect(sent.expected_revision).toBe('7')
    expect(sent.request_id).toMatch(/^[a-f0-9]{32}$/)
    expect(sent.options.visual_enabled).toBe(true)
    expect(screen.getByText(/Actif : non/)).toBeInTheDocument()
    expect(screen.queryByText(/^Commande appliquee/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })
  it('does not overwrite a concurrent revision and invalidates edited validation', async () => {
    const user = userEvent.setup()
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('switch', { name: 'Effets visuels' }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    vi.mocked(environmentSimulations.save).mockImplementation(async value => ({ state: 'refused', request_id: value.request_id, code: 'RevisionConflict' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/RevisionConflict/)).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Effets visuels' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    expect(environmentSimulations.start).not.toHaveBeenCalled()
  })
  it('asks for restoration confirmation and sends the exact layer version', async () => {
    const user = userEvent.setup()
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('button', { name: /Restaurer/ }))
    expect(environmentSimulations.command).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByText(/En attente d'application/)).toBeInTheDocument()
    expect(environmentSimulations.command).toHaveBeenCalledWith(expect.objectContaining({
      boot_id: '10', simulation_id: '9007199254740993', expected_generation: '2', expected_revision: '4', action: 'restore', checkpoint_id: '3',
    }))
  })
  it('starts only from the server catalog with a frozen cohort and visual mode', async () => {
    const user = userEvent.setup()
    const data = loaded()
    data.config.active_options.visual_enabled = true
    data.config.options.visual_enabled = true
    vi.mocked(environmentSimulations.load).mockResolvedValue(data)
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('combobox', { name: 'Audience' }))
    await user.click(screen.getByRole('option', { name: /Presents a T|Présents à T/ }))
    await user.click(screen.getByRole('button', { name: /Demarrer|Démarrer/ }))
    await screen.findByText(/En attente d'application/)
    expect(environmentSimulations.start).toHaveBeenCalledWith(expect.objectContaining({ world: 0, zone: 7, partition: '0',
      mode: 'visual', audience: { kind: 'cohort' }, admission: 'frozen_at_t', content_hash: 'a'.repeat(64), expected_revision: '7' }))
  })
  it('never grants mutation controls to a viewer or a revoked operator', async () => {
    auth.admin = false
    const { rerender } = render(<EnvironmentSimulations />)
    expect(await screen.findByText(/Acces administrateur requis|Accès administrateur requis/)).toBeInTheDocument()
    expect(environmentSimulations.load).not.toHaveBeenCalled()
    auth.admin = true
    rerender(<EnvironmentSimulations />)
    await screen.findByRole('switch', { name: 'Effets visuels' })
    auth.admin = false
    rerender(<EnvironmentSimulations />)
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument()
  })
  it('retries an ambiguous request with the same id, never a new command', async () => {
    const user = userEvent.setup()
    vi.mocked(environmentSimulations.command).mockRejectedValueOnce(new Error('timeout'))
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('button', { name: /Suspendre/ }))
    await screen.findByText(/Statut a confirmer|Statut à confirmer/)
    await user.click(screen.getByRole('button', { name: /Reessayer|Réessayer/ }))
    await screen.findByText(/En attente d'application/)
    expect(environmentSimulations.command).toHaveBeenCalledTimes(2)
    expect(vi.mocked(environmentSimulations.command).mock.calls[0][0]).toEqual(vi.mocked(environmentSimulations.command).mock.calls[1][0])
  })
  it('ignores a late command result from a previous operator', async () => {
    const user = userEvent.setup()
    let finish!: (value: { state: 'applied'; request_id: string; generation: string; revision: string }) => void
    vi.mocked(environmentSimulations.command).mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const { rerender } = render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('button', { name: /Suspendre/ }))
    const id = vi.mocked(environmentSimulations.command).mock.calls[0][0].request_id
    auth.id = 43
    rerender(<EnvironmentSimulations />)
    finish({ state: 'applied', request_id: id, generation: '2', revision: '5' })
    await waitFor(() => expect(screen.getByRole('button', { name: /Suspendre/ })).toBeEnabled())
    expect(screen.queryByText(/Commande appliquee/)).not.toBeInTheDocument()
    expect(screen.queryByText(id)).not.toBeInTheDocument()
  })
  it('confirms queued state with a read-only lookup before adopting active server values', async () => {
    const user = userEvent.setup()
    render(<EnvironmentSimulations />)
    await user.click(await screen.findByRole('switch', { name: 'Effets visuels' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/En attente d'application/)
    expect(screen.getByText(/Actif : non/)).toBeInTheDocument()
    const id = vi.mocked(environmentSimulations.save).mock.calls[0][0].request_id
    vi.mocked(environmentSimulations.status).mockResolvedValue({ state: 'applied', request_id: id, generation: '0', revision: '8' })
    const fresh = loaded()
    fresh.config.revision = '8'; fresh.config.applied_revision = '8'
    fresh.config.options.visual_enabled = true; fresh.config.active_options.visual_enabled = true
    vi.mocked(environmentSimulations.load).mockResolvedValue(fresh)
    await user.click(screen.getByRole('button', { name: 'Verifier le statut' }))
    expect(await screen.findByText(/Actif : oui/)).toBeInTheDocument()
    expect(screen.getByText(/Commande appliquee - revision 8/)).toBeInTheDocument()
    expect(environmentSimulations.status).toHaveBeenCalledWith(id)
    expect(environmentSimulations.save).toHaveBeenCalledTimes(1)
  })
})
