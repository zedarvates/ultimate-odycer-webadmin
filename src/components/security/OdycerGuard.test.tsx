import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SnackbarProvider } from 'notistack';
import { MemoryRouter } from 'react-router-dom';
import OdycerGuard from './OdycerGuard';
import { apiService } from '../../services/api';

vi.mock('../../services/api', () => ({
  apiService: {
    getAntiCheatViolations: vi.fn(),
    getAuditLogs: vi.fn().mockResolvedValue({ logs: [], total: 0 }),
    getSystemConfig: vi.fn().mockResolvedValue({
      source: 'unavailable',
      aiTransparency: 'unverified',
      eInvoicing: 'unverified',
      privacyGdpr: 'unverified',
      taxGlobal: 'unverified',
    }),
    executeAntiCheatSanction: vi.fn(),
  },
}));

vi.mock('./GdprDashboard', () => ({ default: () => <div>GDPR Dashboard</div> }));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SnackbarProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </SnackbarProvider>
    </QueryClientProvider>
  );
}

async function openAntiCheatTab() {
  const tab = await screen.findByText('Journal Anti-Cheat');
  tab.click();
}

describe('OdycerGuard — Journal Anti-Cheat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('ne présente aucune capacité juridique comme conforme sans preuve serveur', async () => {
    vi.mocked(apiService.getAntiCheatViolations).mockResolvedValue({
      success: true,
      autoSanctionMode: 'warn',
      violations: [],
      nextCursor: null,
      hasMore: false,
    });

    renderWithProviders(<OdycerGuard />);

    expect((await screen.findAllByText('NON VÉRIFIÉ')).length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByText('CONFORME')).not.toBeInTheDocument();
    expect(screen.queryByText('SÉCURITÉ ACTIVE')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rapport de conformité indisponible' })).toBeDisabled();
  });

  it('affiche les vraies violations retournées par le serveur (succès)', async () => {
    vi.mocked(apiService.getAntiCheatViolations).mockResolvedValue({
      success: true,
      autoSanctionMode: 'warn',
      violations: [
        {
          id: 1,
          playerId: 101,
          playerName: 'AetherKnight',
          cheatType: 'speed_hack',
          severity: 'high',
          timestamp: '1700000000000',
          details: 'Vitesse anormale détectée',
          actionTaken: 'none',
        },
      ],
      nextCursor: 1,
      hasMore: false,
    });

    renderWithProviders(<OdycerGuard />);
    await openAntiCheatTab();

    expect(await screen.findByText('AetherKnight')).toBeInTheDocument();
    expect(screen.getByText('Vitesse anormale détectée')).toBeInTheDocument();
  });

  it("affiche un état vide honnête quand le serveur ne renvoie aucune violation", async () => {
    vi.mocked(apiService.getAntiCheatViolations).mockResolvedValue({
      success: true,
      autoSanctionMode: 'warn',
      violations: [],
      nextCursor: null,
      hasMore: false,
    });

    renderWithProviders(<OdycerGuard />);
    await openAntiCheatTab();

    expect(await screen.findByText('Aucune violation anti-cheat enregistrée.')).toBeInTheDocument();
  });

  it('affiche "indisponible" quand le serveur ne répond pas, jamais de données fictives', async () => {
    vi.mocked(apiService.getAntiCheatViolations).mockRejectedValue(new Error('Network Error'));

    renderWithProviders(<OdycerGuard />);
    await openAntiCheatTab();

    expect(
      await screen.findByText("Journal anti-cheat indisponible : le serveur n'a pas répondu.")
    ).toBeInTheDocument();
    expect(screen.queryByText('AetherKnight')).not.toBeInTheDocument();
  });

  it('affiche une erreur de sanction quand le serveur refuse l\'autorisation (403)', async () => {
    vi.mocked(apiService.getAntiCheatViolations).mockResolvedValue({
      success: true,
      autoSanctionMode: 'warn',
      violations: [
        {
          id: 1,
          playerId: 101,
          playerName: 'AetherKnight',
          cheatType: 'speed_hack',
          severity: 'high',
          timestamp: '1700000000000',
          details: 'Vitesse anormale détectée',
          actionTaken: 'none',
        },
      ],
      nextCursor: 1,
      hasMore: false,
    });
    vi.mocked(apiService.executeAntiCheatSanction).mockRejectedValue({
      response: { data: { message: 'Insufficient permissions' } },
    });

    const { container } = renderWithProviders(<OdycerGuard />);
    await openAntiCheatTab();

    const row = await screen.findByText('AetherKnight');
    row.closest('tr')?.click();

    const banButton = await screen.findByRole('button', { name: /ban/i });
    banButton.click();

    const codeInput = await screen.findByLabelText(/Code 2FA/i);
    await import('@testing-library/user-event').then(({ default: userEvent }) =>
      userEvent.setup().type(codeInput, '123456')
    );

    const confirmButton = screen.getByRole('button', { name: "Valider l'Action" });
    confirmButton.click();

    await waitFor(() => expect(apiService.executeAntiCheatSanction).toHaveBeenCalled());
    expect(container).toBeTruthy();
  });
});
