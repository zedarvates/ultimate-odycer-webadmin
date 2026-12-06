import { Alert, Box, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'

export default function ReplaySpectator() {
  const { t } = useTranslation()
  return (
    <Box p={3}>
      <Typography variant="h4" component="h1" gutterBottom>
        {t('interface.replay', { defaultValue: 'Replay' })}
      </Typography>
      <Alert severity="info">
        {t('interface.replayUnavailable', { defaultValue: 'Replay playback is unavailable in this WebAdmin.' })}
      </Alert>
    </Box>
  )
}
