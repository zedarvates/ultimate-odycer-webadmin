import { Alert, Box, Button, Stack } from '@mui/material'
import SupportTickets from './SupportTickets'

export const GmTicketQueueTab = () => (
  <>
    <Box sx={{ px: 3, pt: 3 }}>
      <Stack spacing={2}>
        <Alert severity="info">
          Cette file utilise les dossiers de l’assistance enregistrés par le serveur.
          Les réponses et résolutions passent par son API.
          L’attribution à un GM et la téléportation sont indisponibles.
        </Alert>
        {/* [Scaffolding / Proxy] No GM assignment or teleport command is connected. */}
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button variant="outlined" disabled>Attribuer au GM</Button>
          <Button variant="outlined" disabled>Téléporter vers le joueur</Button>
        </Stack>
      </Stack>
    </Box>
    <SupportTickets />
  </>
)

export default GmTicketQueueTab
