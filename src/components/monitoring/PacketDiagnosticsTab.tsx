import { Alert, Box, Button, Link, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

// [Scaffolding / Proxy] No native per-opcode profiling endpoint is connected.
export const PacketDiagnosticsTab = () => (
  <Box sx={{ p: 3 }}>
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">Diagnostic des paquets réseau</Typography>
      <Alert severity="warning">
        Le profilage par opcode est indisponible sur cette instance.
        Aucune mesure de volume, de nombre ou de taille des paquets n’est fournie à cet écran.
      </Alert>
      <Button variant="outlined" disabled sx={{ alignSelf: 'flex-start' }}>
        Actualiser les profils
      </Button>
      <Typography color="text.secondary">
        Les autres lectures de supervision restent accessibles dans le monitoring.
      </Typography>
      <Link component={RouterLink} to="/monitoring" sx={{ alignSelf: 'flex-start' }}>
        Consulter le monitoring
      </Link>
    </Stack>
  </Box>
)

export default PacketDiagnosticsTab
