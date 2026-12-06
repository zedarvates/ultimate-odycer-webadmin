import { Alert, Box, Button, Stack, Typography } from '@mui/material'

// [Scaffolding / Proxy] No authoritative IPC collector or handoff command is connected.
export const ClusterIpcTopologyMonitor = () => (
  <Box sx={{ p: 2.5 }}>
    <Stack spacing={2}>
      <Typography variant="h6">Topologie du cluster et trafic IPC</Typography>
      <Alert severity="warning">
        Télémétrie IPC indisponible : aucun collecteur de nœuds ou de paquets n’est raccordé à cet écran.
      </Alert>
      <Typography color="text.secondary">
        Le nombre de nœuds, les sessions, le débit et la latence ne peuvent pas être confirmés.
      </Typography>
      <Button variant="outlined" disabled>Handoff joueur indisponible</Button>
    </Stack>
  </Box>
)
