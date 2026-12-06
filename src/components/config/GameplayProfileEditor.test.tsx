import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import GameplayProfileEditor from './GameplayProfileEditor'
import ConfigEditor from './ConfigEditor'

import { gameplayProfiles } from '../../services/gameplayProfiles'
import type { GameplayOptions, GameplaySchema, GameplaySnapshot } from '../../services/gameplayProfiles'

vi.mock('../../services/api', () => ({ apiService: { getSystemConfig: vi.fn(async () => ({})) } }))
vi.mock('./NotificationAlertsHub', () => ({ default: () => null }))
vi.mock('../../services/gameplayProfiles', () => ({ gameplayProfiles: { load: vi.fn(), validate: vi.fn(), save: vi.fn() } }))
const options: GameplayOptions = { profile: 'custom', player_damage: 'existing_rules', loot_distribution: 'group_preferences',
  group_kill_credit: true, dungeon_player_limit: 5, spawn_protection_seconds: 30, vr_simulation: true }
const arpg: GameplayOptions = { ...options, profile: 'arpg', player_damage: 'disabled', dungeon_player_limit: 4,
  spawn_protection_seconds: 3, vr_simulation: false }
const snapshot: GameplaySnapshot = { schema_version: 1, revision: 7, applied_revision: 7, updated_by: null,
  options, active_options: options, restart_required: false }
const schema: GameplaySchema = { schema_version: 1,
  fields: [{ key: 'group_kill_credit', label: 'Crédit partagé', kind: 'boolean', choices: [], min: null, max: null, application: 'next_tick' }],
  presets: [{ id: 'arpg', label: 'ARPG coopératif', options: arpg }], unavailable: [] }

describe('Gameplay profile persistence', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(gameplayProfiles.load).mockResolvedValue({ schema, snapshot })
    vi.mocked(gameplayProfiles.validate).mockResolvedValue({ valid: true, revision_matches: true, restart_required: false, options })
  })
  it('does not invent settings or report success when the server is unavailable', async () => {
    vi.mocked(gameplayProfiles.load).mockRejectedValue(new Error('503'))
    render(<GameplayProfileEditor />)
    expect(await screen.findByText(/Impossible de charger la configuration/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument()
    expect(gameplayProfiles.save).not.toHaveBeenCalled()
  })
  it('uses the server preset and sends the original revision with the validated options', async () => {
    const user = userEvent.setup()
    vi.mocked(gameplayProfiles.save).mockResolvedValue({ ...snapshot, revision: 8, options: arpg, restart_required: true })
    render(<GameplayProfileEditor />)
    await user.click(await screen.findByRole('combobox', { name: 'Preset' }))
    await user.click(await screen.findByRole('option', { name: 'ARPG coopératif' }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(gameplayProfiles.validate).toHaveBeenCalledWith(7, arpg)
    expect(gameplayProfiles.save).toHaveBeenCalledWith(7, arpg)
    expect(await screen.findByText('Révision 8 enregistrée dans gameplay.json.')).toBeInTheDocument()
    expect(screen.getByText(/Les changements attendent leur application/)).toBeInTheDocument()
    expect(screen.getByText(/conservent leurs valeurs actives/)).toBeInTheDocument()
  })
  it('invalidates validation after an option is edited', async () => {
    const user = userEvent.setup()
    render(<GameplayProfileEditor />)
    await user.click(await screen.findByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('switch', { name: 'Crédit partagé' }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    expect(gameplayProfiles.save).not.toHaveBeenCalled()
  })
  it('persists the private dungeon choice while retaining the active startup mode', async () => {
    const user = userEvent.setup()
    const requested = { ...options, private_dungeons: true }
    vi.mocked(gameplayProfiles.load).mockResolvedValue({ schema: { ...schema,
      fields: [{ key: 'private_dungeons', label: 'Donjons privés par groupe', kind: 'boolean',
        choices: [], min: null, max: null, application: 'restart' }] },
      snapshot: { ...snapshot, options: { ...options, private_dungeons: false }, active_options: { ...options, private_dungeons: false } } })
    vi.mocked(gameplayProfiles.validate).mockResolvedValue({ valid: true, revision_matches: true, restart_required: true, options: requested })
    vi.mocked(gameplayProfiles.save).mockResolvedValue({ ...snapshot, revision: 8, options: requested,
      active_options: { ...options, private_dungeons: false }, restart_required: true })
    render(<GameplayProfileEditor />)
    await user.click(await screen.findByRole('switch', { name: 'Donjons privés par groupe' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(gameplayProfiles.save).toHaveBeenCalledWith(7, requested)
    expect(await screen.findByText(/conservent leurs valeurs actives/)).toBeInTheDocument()
  })
  it('saves Classic 3D from Configuration while showing VR as the active mode', async () => {
    const user = userEvent.setup()
    const requested = { ...options, vr_simulation: false }
    vi.mocked(gameplayProfiles.load).mockResolvedValue({
      schema: { ...schema, fields: [...schema.fields, { key: 'vr_simulation', label: 'Simulation VR',
        kind: 'boolean', choices: [], min: null, max: null, application: 'restart' }] },
      snapshot,
    })
    vi.mocked(gameplayProfiles.validate).mockResolvedValue({
      valid: true, revision_matches: true, restart_required: true, options: requested,
    })
    vi.mocked(gameplayProfiles.save).mockResolvedValue({
      ...snapshot, revision: 8, options: requested, restart_required: true,
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><ConfigEditor /></QueryClientProvider>)

    await user.click(screen.getByRole('tab', { name: 'Comportements du jeu' }))
    await user.click(await screen.findByRole('combobox', { name: 'Mode du serveur' }))
    await user.click(await screen.findByRole('option', { name: 'Classique 3D' }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(gameplayProfiles.save).toHaveBeenCalledWith(7, requested)
    expect(await screen.findByText('Mode enregistré : Classique 3D')).toBeInTheDocument()
    expect(screen.getByText('Mode actif : VR')).toBeInTheDocument()
    expect(screen.getByText(/conservent leurs valeurs actives/)).toBeInTheDocument()
  })
  it('keeps the draft and reports a rejected concurrent save', async () => {
    const user = userEvent.setup()
    vi.mocked(gameplayProfiles.save).mockRejectedValue(new Error('409'))
    render(<GameplayProfileEditor />)
    await user.click(await screen.findByRole('switch', { name: 'Crédit partagé' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/Enregistrement refusé/)).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Crédit partagé' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    expect(screen.queryByText(/enregistrée dans gameplay.json/)).not.toBeInTheDocument()
  })
})
