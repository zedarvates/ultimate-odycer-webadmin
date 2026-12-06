import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Box, TextField, MenuItem, Typography } from '@mui/material';
import { getServerConnection, saveServerConnection, serverHeaders, type ServerConnection } from '../../config/serverConnection';
import { API_BASE_URL, PRIVATE_PILOT } from '../../config/runtime.config';

function DirectConnection() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'checking' | 'healthy' | 'unavailable'>('checking');
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/health`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => response.ok && (await response.json())?.status === 'healthy')
      .then((healthy) => {
        if (!controller.signal.aborted) setStatus(healthy ? 'healthy' : 'unavailable');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });
    return () => controller.abort();
  }, []);

  if (status === 'healthy') return <Alert severity="success">{t('interface.healthy')}</Alert>;
  if (status === 'unavailable') return <Alert severity="warning">{t('interface.unavailable')}</Alert>;
  return <Alert severity="info">{t('interface.checking')}</Alert>;
}

export default function HostingConnection() {
  return PRIVATE_PILOT ? <DirectConnection /> : <RelayConnection />;
}

function RelayConnection() {
  const [message, setMessage] = useState('Vérification de la connexion au serveur…');
  const [connected, setConnected] = useState(false);
  const initial = getServerConnection();
  const [host, setHost] = useState(initial.host);
  const [port, setPort] = useState(String(initial.port));
  const [mode, setMode] = useState<ServerConnection['mode']>(initial.mode);
  const [protocol, setProtocol] = useState<ServerConnection['protocol']>(initial.protocol);
  const [checking, setChecking] = useState(false);
  const [inputError, setInputError] = useState('');
  const draft = (): ServerConnection => ({ host: host.trim(), port: Number(port), mode, protocol });
  useEffect(() => {
    const controller = new AbortController();
    fetch('/hosting/status', { cache: 'no-store', signal: controller.signal, headers: serverHeaders() })
      .then(async (response) => {
        const status = await response.json();
        setConnected(response.ok && status.connected === true);
        setMessage(status.reason || 'Le serveur est inaccessible.');
      })
      .catch(() => { if (!controller.signal.aborted) { setConnected(false); setMessage('Impossible de vérifier la connexion au serveur.'); } });
    return () => controller.abort();
  }, []);
  const validate = () => {
    if (!host.trim() || /[\s/@?#\\]/.test(host.trim())) return 'Entrez une IP ou un domaine, sans protocole ni chemin.';
    if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) return 'Le port doit être compris entre 1 et 65535.';
    if (mode === 'internet' && protocol !== 'https') return 'Utilisez HTTPS pour Internet.';
    return '';
  };
  const check = async () => {
    const error = validate(); setInputError(error); if (error) return;
    setChecking(true);
    try {
      const response = await fetch('/hosting/target/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft()) });
      const result = await response.json(); setConnected(response.ok && result.connected === true); setMessage(result.reason || result.error || 'Connexion indisponible.');
    } catch { setConnected(false); setMessage('Impossible de vérifier ce serveur.'); }
    finally { setChecking(false); }
  };
  const apply = async () => {
    const error = validate(); setInputError(error); if (error) return;
    setChecking(true);
    try {
      const response = await fetch('/hosting/target/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft()) });
      const result = await response.json();
      if (!response.ok || !result.target) { setInputError(result.reason || result.error || 'Configuration invalide.'); return; }
      saveServerConnection(result.target); window.location.replace('/login');
    } catch { setInputError('Impossible d’enregistrer cette configuration.'); }
    finally { setChecking(false); }
  };
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
    <Typography variant="subtitle2">Serveur à connecter</Typography>
    <Box sx={{ display: 'flex', gap: 1.5 }}>
      <TextField label="Adresse ou IP" value={host} onChange={(event) => setHost(event.target.value)} placeholder="192.168.1.50 ou admin.exemple.fr" size="small" sx={{ flex: 1, minWidth: 0 }} />
      <TextField label="Port" value={port} onChange={(event) => setPort(event.target.value)} size="small" inputProps={{ inputMode: 'numeric', maxLength: 5 }} sx={{ width: 100 }} />
    </Box>
    <Box sx={{ display: 'flex', gap: 1.5 }}>
      <TextField select label="Accès" value={mode} onChange={(event) => { const next = event.target.value as ServerConnection['mode']; setMode(next); if (next === 'internet') setProtocol('https'); }} size="small" sx={{ flex: 1 }}>
        <MenuItem value="relay">Réseau local / relais</MenuItem><MenuItem value="internet">Internet</MenuItem>
      </TextField>
      <TextField select label="Protocole" value={protocol} disabled={mode === 'internet'} onChange={(event) => setProtocol(event.target.value as ServerConnection['protocol'])} size="small" sx={{ width: 120 }}>
        <MenuItem value="http">HTTP</MenuItem><MenuItem value="https">HTTPS</MenuItem>
      </TextField>
    </Box>
    <Typography variant="caption" color="text.secondary">{mode === 'relay' ? 'L’adresse doit être accessible depuis la machine du relais. Localhost désigne cette machine.' : 'Le serveur doit être accessible en HTTPS depuis Internet.'} Changer de serveur ferme la session administrateur.</Typography>
    {inputError && <Alert severity="error">{inputError}</Alert>}
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Button size="small" variant="outlined" onClick={check} disabled={checking}>{checking ? 'Test en cours…' : 'Tester'}</Button>
      <Button size="small" variant="outlined" onClick={apply} disabled={checking}>Appliquer</Button>
    </Box>
    <Alert severity={connected ? 'success' : 'warning'}>{message}</Alert>
  </Box>;
}
