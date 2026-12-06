import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
const notify = vi.hoisted(() => vi.fn())
const writeClipboard = vi.hoisted(() => vi.fn())

vi.mock('../../services/api', () => ({ apiService: api }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: notify }) }))

import i18n, { languages } from '../../i18n/config'
import UpdateManager from './UpdateManager'


const baseStatus = {
  version: 'dev-20261030.3',
  schema_version: 76,
  channel: 'configured',
  channel_version: 'dev-20261030.4',
  schema_min: 76,
  artifacts: 2,
  update_available: true,
  apply_supported: true,
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    <QueryClientProvider client={client}>
      <UpdateManager />
    </QueryClientProvider>,
  )
  return { ...view, client }
}

beforeEach(async () => {
  await i18n.changeLanguage('fr')
  vi.resetAllMocks()
  sessionStorage.clear()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: writeClipboard } })
  writeClipboard.mockResolvedValue(undefined)
  api.get.mockResolvedValue({ data: baseStatus })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const updateHintKey = 'webadmin.update.pending-operation.v1'

function authenticate(id = 1) {
  const token = 'fixture.' + btoa(JSON.stringify({ sub: id, username: 'admin-' + id, role: 'admin', exp: 9999999999 })) + '.test'
  sessionStorage.setItem('auth_token', token)
  return token
}

async function submitInstall() {
  fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
  fireEvent.click(screen.getByRole('button', { name: /Confirmer l’installation/i }))
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
}

const rateLimitNotice = 'Le serveur limite temporairement les requêtes. La lecture de l’état reprendra automatiquement.'
const rateLimit = (headers = {}) => ({ isAxiosError: true, response: { status: 429, headers } })
const advance = async (ms: number) => {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

describe('UpdateManager recovers from native HTTP 429 responses', () => {
  it('respects the fallback window even after reloading the screen that had no status', async () => {
    authenticate()
    vi.useFakeTimers()
    api.get.mockRejectedValueOnce(rateLimit())
    const first = show()
    await advance(20)
    expect(screen.getByText(rateLimitNotice)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeDisabled()
    expect(api.get).toHaveBeenCalledTimes(1)

    first.unmount()
    const { client } = show()
    await act(async () => { await client.invalidateQueries({ queryKey: ['update-status'] }) })
    await advance(59_000)
    expect(screen.getByText(rateLimitNotice)).toBeVisible()
    expect(api.get).toHaveBeenCalledTimes(1)

    await advance(1_100)
    expect(screen.queryByText(rateLimitNotice)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeEnabled()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('keeps an acknowledged rollback pending through Retry-After and resumes only its status read', async () => {
    authenticate()
    vi.useFakeTimers()
    api.get.mockResolvedValueOnce({ data: { ...baseStatus, rollback_supported: true } })
    const { client } = show()
    await advance(20)
    fireEvent.click(screen.getByRole('button', { name: 'Revenir à la version précédente' }))
    api.post.mockResolvedValueOnce({ data: { ok: true, status: 'queued' } })
    api.get.mockRejectedValueOnce(rateLimit({ 'retry-after': '2' }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    await advance(350)

    expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/rollback', { confirm: true })
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(screen.getByText(new RegExp(rateLimitNotice.replaceAll('.', '\\.')))).toBeVisible()
    expect(screen.getByRole('button', { name: 'Actualiser l’état' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Revenir à la version précédente' })).toBeDisabled()
    expect(sessionStorage.getItem(updateHintKey)).toContain('"acknowledged":true')

    await act(async () => { await client.invalidateQueries({ queryKey: ['update-status'] }) })
    await advance(1_000)
    expect(api.get).toHaveBeenCalledTimes(2)
    api.get.mockResolvedValue({ data: {
      ...baseStatus, version: 'dev-20261030.2', activation: { status: 'rolled_back', updated_at: '2026-10-30T00:00:00Z' },
    } })
    await advance(1_100)
    expect(api.get).toHaveBeenCalledTimes(3)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(new RegExp(rateLimitNotice.replaceAll('.', '\\.')))).not.toBeInTheDocument()
    expect(sessionStorage.getItem(updateHintKey)).toBeNull()
  })

  it('handles a refused write without replaying it after the cooldown', async () => {
    authenticate()
    vi.useFakeTimers()
    show()
    await advance(20)
    api.post.mockRejectedValueOnce(rateLimit({ 'retry-after': new Date(Date.now() + 2_000).toUTCString() }))
    fireEvent.click(screen.getByRole('button', { name: 'Installer et redémarrer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’installation' }))
    await advance(350)
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/apply', { version: baseStatus.channel_version, confirm: true })
    expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeDisabled()
    expect(sessionStorage.getItem(updateHintKey)).toBeNull()
    await advance(2_100)
    expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeEnabled()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(api.post).toHaveBeenCalledTimes(1)
  })
})


describe('UpdateManager prepares a signed update', () => {
  const needsArchive = {
    ...baseStatus, prepare_supported: true, apply_supported: false,
    activation_blocker: 'release_not_staged',
  }

  it('prepares only the displayed version and enables installation after a fresh server status', async () => {
    api.get.mockResolvedValue({ data: needsArchive })
    api.post.mockImplementation(() => {
      api.get.mockResolvedValue({ data: {
        ...needsArchive, prepare_supported: false, rollback_supported: true,
        preparation: { status: 'downloading', version: baseStatus.channel_version },
      } })
      return Promise.resolve({ data: { ok: true } })
    })
    const { client } = show()
    fireEvent.click(await screen.findByRole('button', { name: 'Télécharger et préparer' }))
    expect(await screen.findByText(/Téléchargement et vérification de .* en cours/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Revenir à la version précédente' })).toBeDisabled()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/prepare', { version: baseStatus.channel_version })

    api.get.mockResolvedValue({ data: baseStatus })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeEnabled())
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('restores preparation status after reloading and allows a retry if the worker fails', async () => {
    api.get.mockResolvedValue({ data: {
      ...needsArchive, prepare_supported: false,
      preparation: { status: 'downloading', version: baseStatus.channel_version },
    } })
    const original = show()
    expect(await screen.findByText(/Téléchargement et vérification/)).toBeVisible()
    original.unmount()
    const { client } = show()
    expect(await screen.findByText(/Téléchargement et vérification/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Télécharger et préparer' })).toBeDisabled()
    api.get.mockResolvedValue({ data: {
      ...needsArchive, preparation: { status: 'failed', version: baseStatus.channel_version },
    } })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/La préparation de .* a échoué/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Télécharger et préparer' })).toBeEnabled()
    expect(api.post).not.toHaveBeenCalled()
  })
})

describe('UpdateManager tracks requested activation after reloading', () => {
  it('records an install before its POST answers and restores verification without submitting again', async () => {
    const token = authenticate()
    let received: string | null = null
    api.post.mockImplementation(() => {
      received = sessionStorage.getItem(updateHintKey)
      return new Promise(() => {})
    })
    const initial = show()
    await submitInstall()
    expect(received).toContain('"action":"install"')
    expect(received).not.toContain(token)
    initial.unmount()

    const resumed = show()
    expect(await screen.findByText('Réponse de la commande non reçue')).toBeVisible()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()
    api.get.mockResolvedValue({ data: {
      ...baseStatus, version: baseStatus.channel_version, update_available: false,
      rollback_supported: true, activation: { status: 'activated', target_version: baseStatus.channel_version },
    } })
    await act(() => resumed.client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/Activation terminée et contrôles/i)).toBeVisible()
    await waitFor(() => expect(sessionStorage.getItem(updateHintKey)).toBeNull())
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('restores a confirmed rollback after reloading until its own result replaces the previous activation', async () => {
    authenticate()
    const old = {
      ...baseStatus, version: baseStatus.channel_version, update_available: false, rollback_supported: true,
      activation: { status: 'activated', target_version: baseStatus.channel_version },
    }
    api.get.mockResolvedValue({ data: old })
    api.post.mockResolvedValue({ data: { ok: true, status: 'rollback_started' } })
    const initial = show()
    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    await waitFor(() => expect(sessionStorage.getItem(updateHintKey)).toContain('"acknowledged":true'))
    initial.unmount()

    const resumed = show()
    expect(await screen.findByText('Restauration demandée')).toBeVisible()
    expect(screen.queryByText(/Activation terminée et contrôles/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Revenir à la version précédente/i })).toBeDisabled()

    api.get.mockResolvedValue({ data: { ...baseStatus, activation: { status: 'rolled_back' } } })
    await act(() => resumed.client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText('Version précédente restaurée')).toBeVisible()
    await waitFor(() => expect(sessionStorage.getItem(updateHintKey)).toBeNull())
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it.each(['account', 'server'])('does not reuse a pending request for a different %s', async (kind) => {
    authenticate()
    api.post.mockImplementation(() => new Promise(() => {}))
    const initial = show()
    await submitInstall()
    expect(sessionStorage.getItem(updateHintKey)).not.toBeNull()
    initial.unmount()
    if (kind === 'account') authenticate(2)
    else sessionStorage.setItem('webadmin.server.connection.v1', JSON.stringify({
      host: 'another.test', port: 443, protocol: 'https', mode: 'internet',
    }))

    show()
    expect(await screen.findByRole('button', { name: /Installer et redémarrer/i })).toBeEnabled()
    expect(screen.queryByText('Réponse de la commande non reçue')).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })
})

describe('UpdateManager automatic activation', () => {
  it('copies the Linux server platform even from a Windows browser', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32')
    api.get.mockResolvedValue({ data: { ...baseStatus, platform: 'linux-x86_64' } })
    show()
    fireEvent.click(await screen.findByRole('button', { name: /Copier le prompt Codex/i }))
    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith(expect.stringContaining('Plateforme : linux-x86_64.')))
    expect(writeClipboard.mock.calls[0][0]).not.toContain('Plateforme : windows-x86_64.')
  })

  it('does not copy an inferred platform when the server platform is unknown', async () => {
    vi.stubEnv('VITE_UPDATE_PLATFORM', '')
    show()
    expect(await screen.findByRole('button', { name: /Copier le prompt Codex/i })).toBeDisabled()
    expect(writeClipboard).not.toHaveBeenCalled()
  })

  it('uses the verified deployment target with the legacy status API', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32')
    vi.stubEnv('VITE_UPDATE_PLATFORM', 'linux-x86_64')
    show()
    fireEvent.click(await screen.findByRole('button', { name: /Copier le prompt Codex/i }))
    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith(expect.stringContaining('Plateforme : linux-x86_64.')))
  })

  it('copies the explicit operator choice when no target metadata is available', async () => {
    vi.stubEnv('VITE_UPDATE_PLATFORM', '')
    show()
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /Plateforme du serveur/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Linux x86-64' }))
    fireEvent.click(screen.getByRole('button', { name: /Copier le prompt Codex/i }))
    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith(expect.stringContaining('Plateforme : linux-x86_64.')))
  })

  it('refuses to override an unsupported server target with the deployment default', async () => {
    vi.stubEnv('VITE_UPDATE_PLATFORM', 'linux-x86_64')
    api.get.mockResolvedValue({ data: { ...baseStatus, platform: 'linux-aarch64' } })
    show()
    expect(await screen.findByRole('button', { name: /Copier le prompt Codex/i })).toBeDisabled()
    expect(screen.getByText(/plateforme indiquée.*pas prise en charge/i)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('reports staged integrity rejection without claiming activation or rollback', async () => {
    api.get.mockResolvedValue({ data: { ...baseStatus, activation: {
      status: 'rejected', reason: 'staging_integrity_failed', rolled_back: false,
    } } })
    show()
    expect(await screen.findByText(/Version préparée refusée avant le redémarrage/i)).toBeInTheDocument()
    expect(screen.getByText(/Préparez à nouveau cette version/i)).toBeInTheDocument()
    expect(screen.queryByText(/Activation terminée et contrôles/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Version précédente restaurée$/i)).not.toBeInTheDocument()
  })

  it('explains why a staged update cannot be installed', async () => {
    api.get.mockResolvedValue({ data: {
      ...baseStatus, apply_supported: false, activation_blocker: 'verified_archive_missing',
    } })
    show()
    expect(await screen.findByText(/L’archive vérifiée doit être conservée/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()
  })

  it('blocks an update whose schema is too new even with the legacy status API', async () => {
    api.get.mockResolvedValue({ data: { ...baseStatus, schema_version: 108, schema_min: 109 } })
    show()
    expect(await screen.findByText(/Schéma PostgreSQL 108.*109/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('requires a new confirmation when the target changes', async () => {
    const { client } = show()
    fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent('dev-20261030.4')
    act(() => {
      client.setQueryData(['update-status'], { ...baseStatus, channel_version: 'dev-20261030.5' })
    })
    expect(await screen.findByText(/La version proposée a changé/i)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('dev-20261030.4')
    expect(screen.getByRole('button', { name: /Confirmer l’installation/i })).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('reports the precise rejection when the server preflight changes after confirmation', async () => {
    api.post.mockRejectedValue({ isAxiosError: true, response: {
      status: 409, data: { ok: false, reason: 'release_not_staged' },
    } })
    show()
    fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’installation/i }))
    expect(await screen.findByText(/n’a pas encore été téléchargée et préparée/i)).toBeInTheDocument()
  })

  it('reports a rollback launch failure and restores the retry control after refreshing status', async () => {
    api.get.mockResolvedValue({
      data: {
        ...baseStatus,
        version: baseStatus.channel_version,
        update_available: false,
        rollback_supported: true,
        activation: { status: 'activated', target_version: baseStatus.channel_version },
      },
    })
    api.post.mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { ok: false, reason: 'rollback_spawn_failed' } },
    })
    show()
    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    expect(await screen.findByText(/Le processus de rollback n’a pas pu démarrer/i)).toBeVisible()
    expect(await screen.findByRole('button', { name: /Revenir à la version précédente/i })).toBeEnabled()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('keeps the previous status visible and blocks commands if the server cannot read the activation state', async () => {
    const { client } = show()
    const install = await screen.findByRole('button', { name: /Installer et redémarrer/i })
    expect(install).toBeEnabled()
    api.get.mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { ok: false, reason: 'activation_state_read_failed' } },
    })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/Le serveur n’a pas pu lire l’état de mise à jour/i)).toBeVisible()
    expect(install).toBeDisabled()
  })

  it('confirms, submits the exact target and reports that services will restart', async () => {
    api.post.mockResolvedValue({
      data: {
        ok: true,
        status: 'activation_started',
        version: 'dev-20261030.4',
        note: 'Le WebAdmin peut se déconnecter pendant la bascule.',
      },
    })
    show()

    fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/redémarrage automatique/i)
    expect(screen.getByRole('dialog')).toHaveTextContent(/rollback automatique/i)
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’installation/i }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/update/apply', {
      version: 'dev-20261030.4',
      confirm: true,
    }))
    expect(await screen.findByText(/Activation lancée/i)).toBeInTheDocument()
  })

  it('shows an automatic rollback reported by the durable activation state', async () => {
    api.get.mockResolvedValue({
      data: {
        ...baseStatus,
        activation: {
          status: 'rolled_back',
          target_version: 'dev-20261030.4',
          reason: 'health_check_failed',
          rolled_back: true,
        },
      },
    })
    show()

    expect(await screen.findByText(/Version précédente restaurée automatiquement/i)).toBeInTheDocument()
    expect(screen.getByText(/health_check_failed/i)).toBeInTheDocument()
  })

  it('keeps the update page visible and retries within three seconds after a restart disconnect', async () => {
    api.get.mockResolvedValueOnce({ data: baseStatus })
      .mockRejectedValueOnce(new Error('Connection reset'))
      .mockResolvedValue({ data: {
        ...baseStatus,
        version: baseStatus.channel_version,
        update_available: false,
        apply_supported: false,
        rollback_supported: true,
        activation: { status: 'activated', target_version: baseStatus.channel_version },
      } })
    api.post.mockResolvedValue({ data: { ok: true, status: 'activation_started' } })
    show()

    fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’installation/i }))
    expect(await screen.findByText(/informations affichées proviennent du dernier état/i)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Mises à jour du serveur' })).toBeVisible()
    expect(screen.getByText('Installation demandée')).toBeVisible()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()

    expect(await screen.findByText(/Activation terminée et contrôles/i, {}, { timeout: 5000 })).toBeVisible()
    expect(screen.queryByText('Installation demandée')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Revenir à la version précédente/i })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  }, 8000)

  it('does not treat the old success state as the result of a newly accepted rollback', async () => {
    const activeRelease = {
      ...baseStatus,
      version: baseStatus.channel_version,
      update_available: false,
      apply_supported: false,
      rollback_supported: true,
      activation: { status: 'activated', target_version: baseStatus.channel_version },
    }
    api.get.mockResolvedValue({ data: activeRelease })
    api.post.mockResolvedValue({ data: { ok: true, status: 'rollback_started' } })
    const { client } = show()

    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    expect(await screen.findByText('Restauration demandée')).toBeVisible()
    expect(screen.queryByText(/Activation terminée et contrôles/i)).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Revenir à la version précédente/i })).toBeDisabled()

    api.get.mockResolvedValue({ data: { ...baseStatus, activation: { status: 'rolled_back' } } })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText('Version précédente restaurée')).toBeVisible()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('distinguishes a new early-exit failure from the previous failure and allows a retry', async () => {
    const activeRelease = {
      ...baseStatus,
      version: baseStatus.channel_version,
      update_available: false,
      rollback_supported: true,
      activation: { status: 'activated', target_version: baseStatus.channel_version, launch_failed_id: 'first' },
    }
    api.get.mockResolvedValue({ data: activeRelease })
    api.post.mockResolvedValue({ data: { ok: true, status: 'rollback_started' } })
    const { client } = show()

    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    expect(await screen.findByText('Restauration demandée')).toBeVisible()

    api.get.mockResolvedValue({ data: { ...activeRelease, activation: { ...activeRelease.activation, launch_failed_id: 'second' } } })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/L’outil de mise à jour s’est arrêté/i)).toBeVisible()
    expect(screen.queryByText('Restauration demandée')).not.toBeInTheDocument()
    expect(screen.queryByText(/Activation terminée et contrôles/i)).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Revenir à la version précédente/i })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it.each([
    {
      message: 'Réponse de la commande non reçue',
      error: { isAxiosError: true, request: {}, code: 'ERR_NETWORK' },
    },
    {
      message: 'Une opération est déjà en cours',
      error: { isAxiosError: true, response: { status: 409, data: { reason: 'activation_in_progress' } } },
    },
  ])('follows a rollback after "$message" until the server confirms the result', async ({ message, error }) => {
    const activeRelease = {
      ...baseStatus,
      version: baseStatus.channel_version,
      update_available: false,
      rollback_supported: true,
      activation: { status: 'activated', target_version: baseStatus.channel_version },
    }
    api.get.mockResolvedValueOnce({ data: activeRelease })
      .mockRejectedValue(new Error('Connection reset'))
    api.post.mockRejectedValue(error)
    const { client } = show()

    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    expect(await screen.findByText(message)).toBeVisible()
    expect(await screen.findByText(/informations affichées proviennent du dernier état/i)).toBeVisible()
    expect(screen.queryByText(/Activation terminée et contrôles/i)).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Revenir à la version précédente/i })).toBeDisabled()

    api.get.mockResolvedValue({ data: { ...baseStatus, activation: { status: 'rolled_back' } } })
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText('Version précédente restaurée')).toBeVisible()
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('requires a fresh server status after the lost-response verification window before allowing another install', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(100_000)
    api.post.mockRejectedValue({ isAxiosError: true, request: {}, code: 'ECONNABORTED' })
    const { client } = show()

    fireEvent.click(await screen.findByRole('button', { name: /Installer et redémarrer/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’installation/i }))
    expect(await screen.findByText('Réponse de la commande non reçue')).toBeVisible()
    expect(await screen.findByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()

    clock.mockReturnValue(115_001)
    api.get.mockRejectedValueOnce(new Error('Server unreachable'))
    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/informations affichées proviennent du dernier état/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeDisabled()

    await act(() => client.invalidateQueries({ queryKey: ['update-status'] }))
    expect(await screen.findByText(/Le dernier état du serveur ne signale aucun changement/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /Installer et redémarrer/i })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('requires a new confirmation when another activation replaces the reviewed rollback', async () => {
    const initialRevision = 'a'.repeat(64)
    const currentRevision = 'b'.repeat(64)
    const state = {
      ...baseStatus,
      rollback_supported: true,
      rollback_revision: initialRevision,
      activation: { status: 'activated', target_version: baseStatus.version },
    }
    api.get.mockResolvedValue({ data: state })
    api.post.mockResolvedValue({ data: { ok: true, status: 'rollback_started' } })
    const { client } = show()

    const open = await screen.findByRole('button', { name: /Revenir à la version précédente/i })
    fireEvent.click(open)
    const confirm = screen.getByRole('button', { name: /Confirmer le rollback/i })
    expect(confirm).toBeEnabled()

    api.get.mockResolvedValue({ data: { ...state, rollback_revision: currentRevision } })
    await act(async () => { await client.invalidateQueries({ queryKey: ['update-status'] }) })
    expect(await screen.findByText(/L’état d’activation a changé/i)).toBeVisible()
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/rollback', {
      confirm: true,
      expected_revision: currentRevision,
    }))
  })

  it('reports a server refusal if the activation changes before it receives the rollback', async () => {
    const revision = 'a'.repeat(64)
    api.get.mockResolvedValue({ data: { ...baseStatus, rollback_supported: true, rollback_revision: revision } })
    api.post.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { ok: false, reason: 'rollback_state_changed' } },
    })
    show()

    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))
    expect(await screen.findByText(/L’état d’activation a changé/i)).toBeVisible()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/rollback', {
      confirm: true,
      expected_revision: revision,
    })
  })

  it('allows an explicit rollback while the signed channel is unavailable', async () => {
    api.get.mockResolvedValue({
      data: {
        ...baseStatus,
        version: 'dev-20261030.4',
        channel: 'directory_missing',
        update_available: false,
        apply_supported: false,
        rollback_supported: true,
        activation: {
          status: 'activated',
          target_version: 'dev-20261030.4',
          rolled_back: false,
        },
      },
    })
    api.post.mockResolvedValue({
      data: {
        ok: true,
        status: 'rollback_started',
        note: 'Le WebAdmin peut se déconnecter pendant la restauration.',
      },
    })
    show()

    fireEvent.click(await screen.findByRole('button', { name: /Revenir à la version précédente/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/restaurer la version précédente/i)
    expect(screen.getByRole('dialog')).toHaveTextContent(/redémarrage automatique/i)
    fireEvent.click(screen.getByRole('button', { name: /Confirmer le rollback/i }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/update/rollback', {
      confirm: true,
    }))
    expect(await screen.findByText(/Rollback lancé/i)).toBeInTheDocument()
  })
})


describe('UpdateManager localization', () => {
  it('provides every update message and diagnostic in the ten interface languages', () => {
    const english = i18n.getResourceBundle('en', 'translation').update
    const keys = Object.keys(english).sort()
    expect(keys).toContain('reason_staging_integrity_failed')
    for (const [locale] of languages) {
      const messages = i18n.getResourceBundle(locale, 'translation').update
      expect(Object.keys(messages).sort()).toEqual(keys)
      expect(Object.values(messages).every(message => typeof message === 'string' && message.trim())).toBe(true)
      for (const key of keys) {
        expect(messages[key].match(/{{\w+}}/g)?.sort()).toEqual(english[key].match(/{{\w+}}/g)?.sort())
      }
    }
  })

  it('keeps the confirmed target during a language change and submits its raw version', async () => {
    api.post.mockResolvedValue({ data: { ok: true, version: baseStatus.channel_version } })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Installer et redémarrer' }))
    const targeted = screen.getByRole('dialog')
    expect(targeted).toHaveTextContent(baseStatus.channel_version)
    await act(() => i18n.changeLanguage('ar'))
    expect(targeted).toHaveTextContent('تثبيت الإصدار')
    expect(targeted).toHaveTextContent(baseStatus.channel_version)
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'تأكيد التثبيت' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/update/apply', {
      version: baseStatus.channel_version, confirm: true,
    }))
  })

  it('localizes a refusal and preserves its technical code for support', async () => {
    await i18n.changeLanguage('en')
    api.get.mockResolvedValue({ data: { ...baseStatus, activation: {
      status: 'rejected', reason: 'staging_integrity_failed', rolled_back: false,
    } } })
    show()
    expect(await screen.findByText('Prepared release was rejected before restart')).toBeVisible()
    expect(screen.getByText(/Prepare this version again.*staging_integrity_failed/)).toBeVisible()
    expect(screen.queryByText(/Préparez à nouveau/)).not.toBeInTheDocument()
  })
})
