import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SnackbarProvider } from 'notistack';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ getPlayer:vi.fn(), getAuditLogs:vi.fn(), getPlayerSanctions:vi.fn(), getGdprStatus:vi.fn() }));
vi.mock('../services/api',()=>({apiService:api}));
import PlayerInvestigation from './players/PlayerInvestigation';
afterEach(()=>cleanup());
beforeEach(()=>{
  vi.clearAllMocks();
  api.getPlayer.mockResolvedValue({id:2,username:'Compte test',level:1,is_online:false});
  api.getAuditLogs.mockResolvedValue({logs:[],total:0});
  api.getGdprStatus.mockResolvedValue({user_id:2,deletion_status:'none'});
});
function open() {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><SnackbarProvider><PlayerInvestigation /></SnackbarProvider></QueryClientProvider>);
  fireEvent.change(screen.getByRole('textbox',{name:'Player ID (numérique)'}),{target:{value:'2'}});
  fireEvent.keyDown(screen.getByRole('textbox',{name:'Player ID (numérique)'}),{key:'Enter'});
}
describe('investigation states',()=>{
  it('never turns failed sanctions and GDPR requests into no sanctions or a zero score',async()=>{
    api.getPlayerSanctions.mockRejectedValue(new Error('HTTP 500'));
    api.getGdprStatus.mockRejectedValue(new Error('HTTP 503'));
    open();
    expect(await screen.findByText('Historique des sanctions indisponible. Aucun résultat vide n’a été substitué.')).toBeInTheDocument();
    expect(await screen.findByText('Statut RGPD indisponible. L’absence de demande d’effacement n’est pas confirmée.')).toBeInTheDocument();
    expect(screen.getByText('Score indisponible')).toBeInTheDocument();
    expect(screen.queryByText('Score: 0')).not.toBeInTheDocument();
    expect(screen.queryByText('Aucune sanction enregistrée pour ce joueur.')).not.toBeInTheDocument();
  });
  it('shows actual empty records only after successful API replies',async()=>{
    api.getPlayerSanctions.mockResolvedValue({sanctions:[]}); open();
    expect(await screen.findByText('Aucune sanction enregistrée pour ce joueur.')).toBeInTheDocument();
    expect(screen.getByText('Score: 0')).toBeInTheDocument();
    expect(screen.getByText('Aucune demande d’effacement enregistrée pour ce compte.')).toBeInTheDocument();
  });
  it('keeps the score unavailable while the sanctions request is pending',async()=>{
    api.getPlayerSanctions.mockReturnValue(new Promise(()=>{})); open();
    expect(await screen.findByText('Compte test')).toBeInTheDocument();
    expect(screen.getByText('Score indisponible')).toBeInTheDocument();
    expect(screen.queryByText('Aucune sanction enregistrée pour ce joueur.')).not.toBeInTheDocument();
  });
  it('calculates the displayed index only from successfully loaded normalized actions',async()=>{
    api.getPlayerSanctions.mockResolvedValue({sanctions:[{id:1,timestamp:'2026-10-12T00:00:00Z',action:'ban',details:'Test'},{id:2,timestamp:'2026-10-12T01:00:00Z',action:'mute',details:'Test'}]}); open();
    expect(await screen.findByText('Score: 4')).toBeInTheDocument();
    expect(screen.getByText('Bans enregistrés: 1 | Mutes enregistrés: 1')).toBeInTheDocument();
  });
});
