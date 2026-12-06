import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';

export default function CodexRequest() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const prepare = () => {
    setRequest(`WebAdmin Ultimate Odycer — page ${pathname}\n\nProblème ou amélioration souhaitée :\n\nRésultat attendu :\n\nMerci de vérifier le serveur, corriger si nécessaire et tester le résultat.`);
    setCopied(false); setCopyError(false); setOpen(true);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(request); setCopied(true); setCopyError(false); }
    catch { setCopyError(true); }
  };
  return <>
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
      <Button variant="outlined" size="small" onClick={prepare}>Demander une amélioration à Codex / ChatGPT</Button>
    </Box>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>Préparer une demande pour Codex / ChatGPT</DialogTitle>
      <DialogContent>
        <Typography paragraph>Décrivez votre demande, puis copiez-la dans cette conversation Codex ou dans ChatGPT. Vous pouvez aussi commenter la page dans le navigateur Codex.</Typography>
        <Alert severity="info" sx={{ mb: 2 }}>Aucun message n’est envoyé automatiquement. Les modifications nécessitent ensuite une intervention et des tests. SystAI est l’assistant local distinct.</Alert>
        <TextField label="Demande à copier" multiline minRows={9} fullWidth value={request} onChange={e => { setRequest(e.target.value); setCopied(false); }} />
        <Typography variant="caption">Le brouillon contient uniquement le chemin de la page. Vérifiez votre texte avant de partager des données personnelles ou des secrets.</Typography>
        {copied && <Alert severity="success" role="status">Demande copiée. Collez-la dans votre conversation.</Alert>}
        {copyError && <Alert severity="warning">Copie automatique indisponible : sélectionnez le texte et copiez-le manuellement.</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Fermer</Button><Button onClick={copy} variant="contained" disabled={!request.trim()}>Copier la demande</Button></DialogActions>
    </Dialog>
  </>;
}
