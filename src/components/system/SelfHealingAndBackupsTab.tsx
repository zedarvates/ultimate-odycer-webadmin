import React from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'

// Scaffolding / Proxy: replace the old browser timers with unavailable actions.
export const SelfHealingAndBackupsTab: React.FC = () => (
  <Box sx={{ p: 3 }}>
    <Typography variant="h4" component="h1" gutterBottom>Sauvegarde du monde et rechargement</Typography>
    <Alert severity="warning" sx={{ mb: 3 }}>
      La sauvegarde mondiale et les commandes de rechargement de cet écran sont indisponibles.
    </Alert>
    <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap">
      <Button variant="contained" disabled>Sauvegarde mondiale</Button>
      <Button variant="outlined" disabled>Rechargement à chaud</Button>
    </Stack>
  </Box>
)

export default SelfHealingAndBackupsTab
