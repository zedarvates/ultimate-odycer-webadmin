import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SnackbarProvider } from 'notistack'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getActiveEvents: vi.fn(), getEventTemplates: vi.fn(), triggerEvent: vi.fn(), cancelEvent: vi.fn(),
}))
vi.mock('../services/api', () => ({ default: api, apiService: api }))

import DatabaseBackupPanel from './system/DatabaseBackupPanel'
import SelfHealingAndBackupsTab from './system/SelfHealingAndBackupsTab'
import EventManager from './world/EventManager'

const clients: QueryClient[] = []
function show(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  return render(<QueryClientProvider client={client}><SnackbarProvider>{element}</SnackbarProvider></QueryClientProvider>)
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getActiveEvents.mockResolvedValue([])
  api.getEventTemplates.mockResolvedValue([{ id: 'invasion', name: 'Invasion de Monstres', description: 'Example' }])
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
})
afterEach(() => {
  cleanup()
  clients.splice(0).forEach(client => client.clear())
  vi.unstubAllGlobals()
})

describe('unavailable backup and event operations', () => {
  it('prevents backup actions instead of claiming a locally generated snapshot is durable', () => {
    show(<DatabaseBackupPanel />)
    expect(screen.getByRole('button', { name: /Créer une sauvegarde/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Restaurer une sauvegarde/i })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(/indisponibles/i)
    expect(screen.queryByText(/odycer_db_full_/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Dernier Backup Réussi/i)).not.toBeInTheDocument()
  })

  it('prevents world saves and hot reloads that only completed a browser timer', () => {
    show(<SelfHealingAndBackupsTab />)
    expect(screen.getByRole('button', { name: /Sauvegarde/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Rechargement à chaud/i })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(/indisponibles/i)
    expect(screen.queryByText(/world_save_/)).not.toBeInTheDocument()
  })

  it('shows an event read failure without claiming that no event is active', async () => {
    api.getActiveEvents.mockRejectedValue(new Error('Backend unavailable'))
    show(<EventManager />)
    expect(await screen.findByText(/Lecture des événements indisponible/i)).toBeInTheDocument()
    expect(screen.queryByText(/Aucun événement actif/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Déclencher un événement/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Annuler un événement/i })).toBeDisabled()
  })

  it('shows a genuinely empty weather-event response as empty', async () => {
    show(<EventManager />)
    expect(await screen.findByText(/Aucun événement actif/i)).toBeInTheDocument()
    expect(screen.queryByText(/Lecture des événements indisponible/i)).not.toBeInTheDocument()
  })

  it('displays the native weather event without invented players or progress', async () => {
    api.getActiveEvents.mockResolvedValue([{
      id: 17, type: 'blizzard', position: { x: 0, y: 0 }, radius: 1000,
      intensity: 0.8, start_time: 1792210000000, duration_ms: 600000, active: true,
    }])
    show(<EventManager />)
    expect(await screen.findByText(/blizzard/)).toBeInTheDocument()
    expect(screen.getByText(/#17/)).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText(/Joueurs/)).not.toBeInTheDocument()
  })

  it.each([
    { data: { events: [] }, name: 'non-array response' },
    { data: [{ id: '17', name: 'Invasion', remaining_seconds: 600, participants: 70 }], name: 'unrelated world-event schema' },
    { data: [{ id: 17, type: 'blizzard', intensity: 0.8, duration_ms: -1, active: true }], name: 'negative duration' },
  ])('rejects $name instead of presenting it as an observed event', async ({ data }) => {
    api.getActiveEvents.mockResolvedValue(data)
    show(<EventManager />)
    expect(await screen.findByText(/Lecture des événements indisponible/i)).toBeInTheDocument()
    expect(screen.queryByText(/Aucun événement actif/i)).not.toBeInTheDocument()
  })
})
