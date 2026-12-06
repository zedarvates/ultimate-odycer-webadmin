import { Alert, Box, Typography } from '@mui/material'

export default function UnavailablePanel() {
  return (
    <Box p={3}>
      <Typography variant="h4" component="h1" gutterBottom>Fabrique</Typography>
      <Alert severity="info">Les files et les décisions de production sont indisponibles dans cette édition.</Alert>
    </Box>
  )
}
