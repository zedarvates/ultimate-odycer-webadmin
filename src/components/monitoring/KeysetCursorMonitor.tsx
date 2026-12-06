import React, { useState } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, TextField, Grid, Alert } from '@mui/material';
import KeyIcon from '@mui/icons-material/Key';
import LockIcon from '@mui/icons-material/Lock';
import StorageIcon from '@mui/icons-material/Storage';

export const KeysetCursorMonitor: React.FC = () => {
  const [lastId, setLastId] = useState<number>(9901);
  const [lastSortValue, setLastSortValue] = useState<number>(15000);
  const [encodedToken, setEncodedToken] = useState<string>('a5a55a5a12347ce4-a5a55a5a12347148');
  const [decodedResult, setDecodedResult] = useState<{ id: number; sortValue: number } | null>({ id: 9901, sortValue: 15000 });

  const handleEncode = () => {
    // Simulated Opaque XOR token calculation (0xA5A55A5A12345678)
    const token = `${(BigInt(lastId) ^ BigInt('0xA5A55A5A12345678')).toString(16).padStart(16, '0')}-${(BigInt(lastSortValue) ^ BigInt('0xA5A55A5A12345678')).toString(16).padStart(16, '0')}`;
    setEncodedToken(token);
  };

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(245, 158, 11, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <KeyIcon sx={{ color: '#f59e0b' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Pagination Haute-Performance par Curseur Keyset (`KeysetCursor` - Zero OFFSET)
          </Typography>
        </Box>
        <Chip label="Pagination Déterministe O(1) PostgreSQL" size="small" sx={{ bgcolor: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid #f59e0b' }} />
      </Box>

      <Alert severity="info" icon={<StorageIcon />} sx={{ mb: 2 }}>
        La pagination par curseur Keyset évite les balayages coûteux `OFFSET N` dans PostgreSQL en chiffrant le dernier identifiant et la valeur de tri dans un jeton opaque.
      </Alert>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Stack spacing={2}>
            <TextField
              size="small"
              label="Dernier ID Enregistrement (last_id)"
              type="number"
              value={lastId}
              onChange={(e) => setLastId(Number(e.target.value))}
              sx={{ '& .MuiInputBase-input': { color: '#fff' } }}
            />
            <TextField
              size="small"
              label="Valeur de Tri (last_sort_value)"
              type="number"
              value={lastSortValue}
              onChange={(e) => setLastSortValue(Number(e.target.value))}
              sx={{ '& .MuiInputBase-input': { color: '#fff' } }}
            />
            <Button size="small" variant="contained" onClick={handleEncode} sx={{ bgcolor: '#f59e0b', color: '#000', fontWeight: 'bold' }}>
              Générer Jeton Curseur Opaque
            </Button>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Typography variant="caption" color="gray" display="block" mb={0.5}>
              Jeton Curseur Chiffré (Opaque XOR Scrambled Token):
            </Typography>
            <Typography variant="body2" fontFamily="monospace" color="#38bdf8" sx={{ wordBreak: 'break-all', mb: 2 }}>
              {encodedToken}
            </Typography>

            {decodedResult && (
              <Box>
                <Typography variant="caption" color="gray" display="block">
                  Résultat Décodé Côté Serveur (PostgreSQL Keyset Query):
                </Typography>
                <Typography variant="body2" color="#10b981" fontWeight="bold">
                  WHERE (sort_val, id) &gt; ({decodedResult.sortValue}, {decodedResult.id}) LIMIT 50
                </Typography>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Paper>
  );
};

export default KeysetCursorMonitor;
