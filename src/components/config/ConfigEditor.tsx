import { useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Tabs, Tab, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/api';
import NotificationAlertsHub from './NotificationAlertsHub';
import MobilePresenceEditor from './MobilePresenceEditor';
import GameplayProfileEditor from './GameplayProfileEditor';
import { PRIVATE_PILOT } from '../../config/runtime.config';

export default function ConfigEditor() {
  const [tab, setTab] = useState(0);
  const [draft, setDraft] = useState('{}');
  const [fileError, setFileError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['system-config'], queryFn: () => apiService.getSystemConfig(), retry: 1 });
  let valid = false;
  try { const parsed = JSON.parse(draft); valid = !!parsed && typeof parsed === 'object' && !Array.isArray(parsed); } catch {}
  const exportDraft = () => {
    if (!valid) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(JSON.parse(draft), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'webadmin-configuration-brouillon.json'; link.click(); URL.revokeObjectURL(url);
  };
  return <Box>
    <Tabs value={tab} onChange={(_, value) => setTab(value)}><Tab label="Configuration" /><Tab label="Alertes & Webhooks" /><Tab label="Comportements du jeu" /><Tab label="Entités mobiles" /></Tabs>
    {tab === 0 && <>
      <Typography variant="h4" sx={{ my: 3 }}>Configuration du serveur</Typography>
      {isLoading && <Typography>Lecture de la configuration…</Typography>}
      {isError && <Alert severity="error" action={<Button onClick={() => refetch()}>Réessayer</Button>}>Impossible de lire la configuration du serveur.</Alert>}
      {data && <Alert severity="info" sx={{ mb: 2 }}>{(data as unknown as { source?: string }).source === 'unavailable' ? 'Cette instance ne publie pas encore sa configuration active dans l’API WebAdmin.' : 'La réponse de configuration du serveur a été reçue.'}</Alert>}
      <Card><CardContent>
        <Typography variant="h6">Brouillon JSON local</Typography>
        <Typography paragraph>Importez ou préparez un fichier à exporter. Ce brouillon n’est pas appliqué au serveur : aucune API de sauvegarde de configuration n’est raccordée à cet écran.</Typography>
        <TextField label="Brouillon de configuration" multiline minRows={15} fullWidth value={draft} onChange={e => setDraft(e.target.value)} />
        {!valid && <Alert severity="error">Le brouillon doit être un objet JSON valide.</Alert>}
        {fileError && <Alert severity="error">Le fichier JSON n’a pas pu être lu.</Alert>}
        <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
          <Button variant="contained" disabled={!valid} onClick={exportDraft}>Exporter le brouillon JSON</Button>
          <Button onClick={() => input.current?.click()}>Importer un fichier JSON</Button>
          <input ref={input} hidden type="file" accept=".json,application/json" onChange={async e => {
            const file = e.target.files?.[0]; if (!file) return;
            try { if (file.size > 1024 * 1024) throw new Error('File too large'); setDraft(await file.text()); setFileError(false); } catch { setFileError(true); }
            e.target.value = '';
          }} />
        </Box>
      </CardContent></Card>
    </>}
    {tab === 1 && (PRIVATE_PILOT
      ? <Alert severity="info" sx={{ mt: 2 }}>Alertes et webhooks indisponibles. Le pilote ne dispose pas de fournisseur de notifications ni d’historique persistant.</Alert>
      : <NotificationAlertsHub />)}
    {tab === 3 && <MobilePresenceEditor />}
    {tab === 2 && <Box sx={{ mt: 3 }}><GameplayProfileEditor /></Box>}
  </Box>;
}
