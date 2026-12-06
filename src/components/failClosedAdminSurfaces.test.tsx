import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SnackbarProvider } from 'notistack'
import { beforeEach, describe, expect, it, vi } from 'vitest'
const mockApiService = vi.hoisted(() => ({
  getTickets: vi.fn(),
  commentOnTicket: vi.fn(),
  resolveTicket: vi.fn(),
  getShopItems: vi.fn(),
  getShopQueue: vi.fn(),
  retryShopQueueOrder: vi.fn(),
  getAdminAuctionListings: vi.fn(),
  cancelAuction: vi.fn(),
  getGemPackages: vi.fn(),
  getGameRules: vi.fn(),
  getNotificationChannels: vi.fn(),
  getNotificationEvents: vi.fn(),
  testNotificationChannel: vi.fn(),
}))

vi.mock('../services/api', () => ({ apiService: mockApiService }))
vi.mock('./assistance/ServerAddonsHub', () => ({ default: () => <div>Server add-ons</div> }))
vi.mock('./assistance/FeedbackInbox', () => ({ default: () => <div>Feedback inbox</div> }))

import SupportTickets from './assistance/SupportTickets'
import MultiStoreHub from './economy/MultiStoreHub'
import NotificationAlertsHub from './config/NotificationAlertsHub'
import LiveBalancer from './server/LiveBalancer'

const SURFACE_TEST_TIMEOUT_MS = 20_000

const renderWithProviders = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <SnackbarProvider>{ui}</SnackbarProvider>
    </QueryClientProvider>,
  )
}

describe('fail-closed admin surfaces', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockApiService.getTickets.mockRejectedValue(new Error('Backend unavailable'))
   mockApiService.getShopItems.mockRejectedValue(new Error('Backend unavailable'))
    mockApiService.getShopQueue.mockRejectedValue(new Error('Backend unavailable'))
    mockApiService.getAdminAuctionListings.mockRejectedValue(new Error('Backend unavailable'))
    mockApiService.getGameRules.mockRejectedValue(new Error('Backend unavailable'))
    mockApiService.getGemPackages.mockResolvedValue([])
    mockApiService.getNotificationChannels.mockRejectedValue(new Error('Not implemented'))
    mockApiService.getNotificationEvents.mockRejectedValue(new Error('Not implemented'))
  })

  it('does not turn a ticket API failure into zero counters or sample tickets', async () => {
    renderWithProviders(<SupportTickets />)

    expect(await screen.findByText('Registre des tickets indisponible. Aucun ticket ni compteur n’a été substitué.')).toBeInTheDocument()
    expect(screen.queryByText(/PlayerOne/)).not.toBeInTheDocument()
    expect(screen.queryByText(/GamerX/)).not.toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)

  it('does not turn a shop API failure into an empty or sample premium catalog', async () => {
    renderWithProviders(<MultiStoreHub />)

    expect(await screen.findByText('Catalogue premium indisponible. Aucun article ni volume de ventes n’a été substitué.')).toBeInTheDocument()
    expect(screen.queryByText(/Épée de l'Exilé/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucun article gems\/cosmetic actif/)).not.toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)

  it('does not display example notification channels or delivery events', async () => {
    renderWithProviders(<NotificationAlertsHub />)

    expect(await screen.findByText('Canaux de notification indisponibles. Aucun webhook d’exemple n’est affiché.')).toBeInTheDocument()
    expect(screen.getByText('Historique de livraison indisponible. Aucun événement n’a été substitué.')).toBeInTheDocument()
    expect(screen.queryByText(/Discord Alertes/)).not.toBeInTheDocument()
    expect(screen.queryByText(/SpeedRunner99/)).not.toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)

  it('does not turn a delivery-queue API failure into an empty or sample delivery queue', async () => {
    renderWithProviders(<MultiStoreHub />)

    fireEvent.click(screen.getByRole('tab', { name: 'File de livraison' }))

    expect(
      await screen.findByText('File des livraisons indisponible. Aucune commande n’a été substituée.'),
    ).toBeInTheDocument()
    // Aucun en-tete de table : une file indisponible ne doit pas ressembler a une file vide.
    expect(screen.queryByText('Enregistree')).not.toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)

  it('does not turn an auction API failure into sample listings', async () => {
    renderWithProviders(<MultiStoreHub />)

    fireEvent.click(screen.getByRole('tab', { name: 'Hotel de Ventes (Auction House)' }))

    expect(
      await screen.findByText('Hotel de ventes indisponible. Aucune enchere d exemple n est affichee.'),
    ).toBeInTheDocument()
    // Les ventes inventees ont disparu : plus de pseudo ni de nom d objet fabriques.
    expect(screen.queryByText('Thorin_Shield')).not.toBeInTheDocument()
    expect(screen.queryByText('Epee Runique +5')).not.toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)
  it('keeps Live Balancer closed when game rules cannot be loaded', async () => {
    renderWithProviders(<LiveBalancer />)

    expect(await screen.findByText('Règles du jeu indisponibles ou incompatibles avec le serveur. Aucune valeur n’a été substituée.')).toBeInTheDocument()
    expect(screen.queryByText('Appliquer les changements')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  }, SURFACE_TEST_TIMEOUT_MS)
})
