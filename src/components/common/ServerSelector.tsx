import React, { useId, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import ServerIcon from '@mui/icons-material/Dns'
import RefreshIcon from '@mui/icons-material/Refresh'
import { useTranslation } from 'react-i18next'
import { useSnackbar } from 'notistack'
import { useServer } from '../../contexts/ServerContext'

const statusKeys = {
  online: 'interface.serverOnline',
  offline: 'interface.serverOffline',
  starting: 'interface.serverStarting',
  stopping: 'interface.serverStopping',
  unknown: 'interface.serverUnknown',
}

const ServerSelector: React.FC = () => {
  const { activeServer, refreshServerStatus } = useServer()
  const { enqueueSnackbar } = useSnackbar()
  const { t } = useTranslation()
  const [refreshing, setRefreshing] = useState(false)
  const statusId = useId()

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const confirmed = await refreshServerStatus(activeServer.id)
      enqueueSnackbar(t(confirmed ? 'interface.serverRefreshed' : 'interface.serverUnconfirmed'), {
        variant: confirmed ? 'success' : 'warning',
      })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <Button
      onClick={handleRefresh}
      aria-label={t('interface.refreshInstance', { name: activeServer.name })}
      aria-describedby={statusId}
      aria-busy={refreshing}
      title={activeServer.name}
      fullWidth
      startIcon={<ServerIcon />}
      endIcon={refreshing ? <CircularProgress size={14} /> : <RefreshIcon />}
      variant="outlined"
      disabled={refreshing}
      sx={{
        borderRadius: 3,
        borderColor: 'divider',
        color: 'text.primary',
        minWidth: 0,
        minHeight: 44,
        justifyContent: 'flex-start',
        px: { xs: 0.75, sm: 1.5, md: 2 },
        gap: 0.75,
        '& .MuiButton-startIcon, & .MuiButton-endIcon': {
          m: 0, flexShrink: 0,
          '& > *:nth-of-type(1)': { fontSize: { xs: 16, sm: 20 } },
        },
        '&:hover': {
          borderColor: '#6a00ff',
          bgcolor: 'rgba(106, 0, 255, 0.05)',
        },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0, textAlign: "start" }}>
        <Typography id={statusId} variant="caption" color="text.secondary" noWrap display="block" sx={{ lineHeight: 1.2 }}>
          {t(statusKeys[activeServer.status ?? 'unknown'])}
        </Typography>
        <Typography variant="body2" fontWeight="bold" noWrap>
          {activeServer.name}
        </Typography>
      </Box>
    </Button>
  )
}

export default ServerSelector
