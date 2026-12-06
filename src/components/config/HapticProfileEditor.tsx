import { Alert, Box, Typography } from '@mui/material'

export default function UnavailablePanel() {
  return (
    <Box p={3}>
      <Typography variant="h4" component="h1" gutterBottom>Profil haptique</Typography>
      <Alert severity="info">L’enregistrement des paramètres haptiques est indisponible dans cette édition.</Alert>
    </Box>
  )
}
