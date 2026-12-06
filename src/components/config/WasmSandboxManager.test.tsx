import React from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WasmSandboxManager from './WasmSandboxManager'
import apiService from '../../services/api'

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

const renderManager = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <WasmSandboxManager />
    </QueryClientProvider>,
  )
}

describe('WasmSandboxManager server evidence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows an unavailable registry without substituting preview add-ons', async () => {
    vi.mocked(apiService.get).mockRejectedValue(new Error('Network Error'))

    renderManager()

    expect(await screen.findByText('API serveur indisponible')).toBeInTheDocument()
    expect(screen.getByText('Registre indisponible · aucune donnée substituée')).toBeInTheDocument()
    expect(screen.getByText('Registre d’admission indisponible.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun add-on enregistré.')).not.toBeInTheDocument()
    expect(screen.queryByText(/RPG 2D/)).not.toBeInTheDocument()
    expect(screen.queryByText('Merchant Suite')).not.toBeInTheDocument()
    expect(screen.queryByText('Legacy Weather Bridge')).not.toBeInTheDocument()
    expect(screen.queryByText(/Données de démonstration/)).not.toBeInTheDocument()
  })

  it('keeps a real empty server registry empty', async () => {
    vi.mocked(apiService.get).mockResolvedValue({ data: { addons: [] } })

    renderManager()

    expect(await screen.findByText('API serveur connectée')).toBeInTheDocument()
    expect(screen.getByText('0 add-on(s) · preuves revalidées à chaque décision')).toBeInTheDocument()
    expect(screen.getByText('Aucun add-on enregistré.')).toBeInTheDocument()
    expect(screen.queryByText(/Données de démonstration/)).not.toBeInTheDocument()
  })
})
