import { Alert, Box, Button, Stack, Typography } from '@mui/material'

// [Scaffolding / Proxy] The native inspector has no authoritative game-state integration.
export const LiveEntityInspectorTab = () => (
  <Box sx={{ p: 3 }}>
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">Inspecteur d’entités</Typography>
      <Alert severity="warning">
        Inspection et modification indisponibles. Le serveur ne fournit pas encore
        d’accès à l’état réel des entités depuis cet écran.
      </Alert>
      <Typography color="text.secondary">
        Les propriétés, positions et statistiques ne peuvent pas être consultées ici.
      </Typography>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button variant="outlined" disabled>Inspecter une entité</Button>
        <Button variant="outlined" disabled>Modifier une propriété</Button>
      </Stack>
    </Stack>
  </Box>
)

export default LiveEntityInspectorTab
