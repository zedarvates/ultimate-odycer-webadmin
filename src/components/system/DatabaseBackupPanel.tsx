import React from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'

// Scaffolding / Proxy: these commands have no durable executor yet.
export const DatabaseBackupPanel: React.FC = () => (
  <Box sx={{ p: 3 }}>
    <Typography variant="h4" component="h1" gutterBottom>Sauvegardes et restauration</Typography>
    <Alert severity="warning" sx={{ mb: 3 }}>
      La création, la restauration et la planification de sauvegardes sont indisponibles.
    </Alert>
    <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap">
      <Button variant="contained" disabled>Créer une sauvegarde</Button>
      <Button variant="outlined" disabled>Restaurer une sauvegarde</Button>
      <Button variant="outlined" disabled>Planifier les sauvegardes</Button>
    </Stack>
    <Typography color="text.secondary" sx={{ mt: 3 }}>Historique des sauvegardes indisponible.</Typography>
  </Box>
)

export default DatabaseBackupPanel
