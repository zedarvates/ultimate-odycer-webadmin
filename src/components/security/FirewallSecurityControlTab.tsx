import { Alert, Box, Button, Link, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

// [Scaffolding / Proxy] No operating-system firewall API is connected to this screen.
export const FirewallSecurityControlTab = () => (
  <Box sx={{ p: 3 }}>
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">Pare-feu et sécurité réseau</Typography>
      <Alert severity="warning">
        Gestion du pare-feu indisponible. Cet écran ne dispose pas de connexion au
        pare-feu du système d’exploitation pour consulter ou modifier ses règles.
      </Alert>
      <Typography>Statut du pare-feu : indisponible</Typography>
      <Typography color="text.secondary">
        La liste des IP bloquées, les ports protégés et le nombre d’attaques bloquées
        sont indisponibles.
      </Typography>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button variant="outlined" disabled>Bannir une IP</Button>
        <Button variant="outlined" disabled>Débannir une IP</Button>
        <Button variant="outlined" disabled>Export Linux (nftables)</Button>
        <Button variant="outlined" disabled>Export Windows (netsh)</Button>
      </Stack>
      <Typography color="text.secondary">
        Les violations et sanctions anti-triche du jeu sont consultables dans{' '}
        <Link component={RouterLink} to="/security/guard">OdycerGuard</Link>.
      </Typography>
    </Stack>
  </Box>
)

export default FirewallSecurityControlTab
