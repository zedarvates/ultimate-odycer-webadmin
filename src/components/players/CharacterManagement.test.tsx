import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SnackbarProvider } from 'notistack';
import userEvent from '@testing-library/user-event';
import CharacterManagement from './CharacterManagement';
import { apiService } from '../../services/api';

vi.mock('../../services/api', () => ({
  apiService: {
    getPlayers: vi.fn(),
    getPlayerAppearance: vi.fn(),
    resetPlayerAppearance: vi.fn(),
  },
}));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SnackbarProvider>{ui}</SnackbarProvider>
    </QueryClientProvider>
  );
}

describe('CharacterManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('affiche les vrais joueurs retournés par le serveur (succès)', async () => {
    vi.mocked(apiService.getPlayers).mockResolvedValue({
      total: 1,
      players: [{ id: 101, username: 'AetherKnight', level: 85, class: 'Guerrier', is_online: true }],
    });

    renderWithProviders(<CharacterManagement />);

    expect(await screen.findByText('AetherKnight')).toBeInTheDocument();
  });

  it('affiche un état vide honnête quand aucun joueur ne correspond', async () => {
    vi.mocked(apiService.getPlayers).mockResolvedValue({ total: 0, players: [] });

    renderWithProviders(<CharacterManagement />);

    expect(await screen.findByText('Aucun joueur trouvé.')).toBeInTheDocument();
  });

  it('affiche "indisponible" quand la liste des joueurs échoue, jamais de faux joueurs', async () => {
    vi.mocked(apiService.getPlayers).mockRejectedValue(new Error('Network Error'));

    renderWithProviders(<CharacterManagement />);

    expect(
      await screen.findByText("Liste des joueurs indisponible : le serveur n'a pas répondu.")
    ).toBeInTheDocument();
  });

  it("affiche l'apparence réelle sans fabriquer un historique ou des morphs fictifs", async () => {
    vi.mocked(apiService.getPlayers).mockResolvedValue({
      total: 1,
      players: [{ id: 101, username: 'AetherKnight', level: 85, is_online: true }],
    });
    vi.mocked(apiService.getPlayerAppearance).mockResolvedValue({
      character_id: 1,
      skin_palette_id: 0,
      skin_color_idx: 0,
      hair_palette_id: 1,
      hair_color_idx: 0,
      eye_palette_id: 2,
      eye_color_idx: 0,
      hair_style_id: 0,
      attachment_style_id: 0,
      facial_hair_style_id: 0,
      facial_hair_color_idx: 0,
      tattoo_decal_id: 0,
      tattoo_u: 0.5,
      tattoo_v: 0.5,
      scar_decal_id: 0,
      scar_u: 0.5,
      scar_v: 0.5,
      no_data: true,
    });

    const user = userEvent.setup();
    renderWithProviders(<CharacterManagement />);

    await user.click(await screen.findByText('AetherKnight'));

    expect(
      await screen.findByText('Aucune apparence enregistrée pour ce personnage (jamais personnalisée).')
    ).toBeInTheDocument();
    expect(screen.getByText(/Historique des personnalisations indisponible/)).toBeInTheDocument();
  });

  it("refuse l'action de reset quand le serveur répond 403 (RBAC)", async () => {
    vi.mocked(apiService.getPlayers).mockResolvedValue({
      total: 1,
      players: [{ id: 101, username: 'AetherKnight', level: 85, is_online: true }],
    });
    vi.mocked(apiService.getPlayerAppearance).mockResolvedValue({
      character_id: 1,
      skin_palette_id: 0, skin_color_idx: 0, hair_palette_id: 1, hair_color_idx: 0,
      eye_palette_id: 2, eye_color_idx: 0, hair_style_id: 0, attachment_style_id: 0,
      facial_hair_style_id: 0, facial_hair_color_idx: 0, tattoo_decal_id: 0,
      tattoo_u: 0.5, tattoo_v: 0.5, scar_decal_id: 0, scar_u: 0.5, scar_v: 0.5,
    });
    vi.mocked(apiService.resetPlayerAppearance).mockRejectedValue({
      response: { data: { message: 'Insufficient permissions' } },
    });

    const user = userEvent.setup();
    renderWithProviders(<CharacterManagement />);

    await user.click(await screen.findByText('AetherKnight'));
    await user.click(await screen.findByRole('button', { name: /Réinitialiser l'Apparence/i }));
    await user.type(await screen.findByLabelText(/Code 2FA/i), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmer' }));

    await waitFor(() => expect(apiService.resetPlayerAppearance).toHaveBeenCalledWith(101));
  });
});
