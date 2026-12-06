import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Grid, Paper, Stack, TextField, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { useWebSocket } from '../../hooks/useWebSocket'
import { normalizeLogEntry } from '../../services/logProtocol'
import type { LogEntry } from '../../types/api'

type DisplayLog = LogEntry & { id: string }
type StreamProblem = 'connection' | 'server' | null

const AethericTerminal = () => {
  const { t } = useTranslation()
  const [logs, setLogs] = useState<DisplayLog[]>([])
  const [problem, setProblem] = useState<StreamProblem>(null)
  const [invalidFrame, setInvalidFrame] = useState(false)
  const sequence = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { isConnected, reconnect } = useWebSocket({
    topics: ['logs'],
    onConnect: () => setProblem(null),
    onDisconnect: () => setProblem('connection'),
    onError: () => setProblem('connection'),
    onMessage: message => {
      if (message.type === 'error') {
        setProblem('server')
        return
      }
      if (message.type !== 'logs') return
      const entry = normalizeLogEntry(message.data, message.timestamp)
      if (!entry) {
        setInvalidFrame(true)
        return
      }
      const received = { ...entry, id: 'terminal-log-' + ++sequence.current }
      setLogs(previous => [...previous, received].slice(-200))
    },
  })

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [logs])

  const connectionText = problem === 'server'
    ? t('terminal.stream_server_error', { defaultValue: 'Le serveur a signalé une erreur du flux.' })
    : isConnected
      ? t('terminal.stream_open', { defaultValue: 'Connexion au flux ouverte.' })
      : problem === 'connection'
        ? t('terminal.stream_interrupted', { defaultValue: 'Connexion au flux interrompue.' })
        : t('terminal.stream_not_connected', { defaultValue: 'Flux de logs non connecté.' })

  const quickActions = [
    ['terminal.cmd_teleport', 'Téléportation'],
    ['terminal.cmd_spawn', 'Apparition'],
    ['terminal.cmd_kick', 'Expulsion'],
    ['terminal.cmd_broadcast', 'Annonce'],
  ]
  const clearView = () => {
    setLogs([])
    setInvalidFrame(false)
  }

  return (
    <Box sx={{ p: 3 }} className="page-transition">
      <Typography variant="h4" fontWeight="700" className="gradient-text" sx={{ mb: 2 }}>
        {t('terminal.title', { defaultValue: 'Terminal Aetheric' })}
      </Typography>
      {/* [Scaffolding / Proxy] /server/execute is rejected by the native route policy. */}
      <Alert severity="warning" sx={{ mb: 2 }}>
        {t('terminal.commands_unavailable', {
          defaultValue: 'Commandes serveur indisponibles. L’exécution de commandes n’est pas raccordée à cette console.',
        })}
      </Alert>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <Alert role="status" severity={problem ? 'warning' : isConnected ? 'success' : 'info'} sx={{ flexGrow: 1 }}>
          {connectionText}
        </Alert>
        <Button onClick={reconnect} disabled={isConnected && problem === null}>
          {t('terminal.reconnect_stream', { defaultValue: 'Reconnecter le flux' })}
        </Button>
      </Stack>
      {invalidFrame && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t('terminal.invalid_log_frame', { defaultValue: 'Une trame de log incompatible a été ignorée.' })}
        </Alert>
      )}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 9 }}>
          <Paper sx={{ p: 2, bgcolor: '#050507', borderRadius: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2} sx={{ mb: 2 }}>
              <Typography variant="caption" color="text.secondary">
                {t('terminal.displayed_lines', {
                  defaultValue: `${logs.length} ${logs.length === 1 ? 'ligne affichée' : 'lignes affichées'}`,
                  count: logs.length,
                })}
              </Typography>
              <Button onClick={clearView} disabled={logs.length === 0}>
                {t('terminal.clear_view', { defaultValue: 'Vider la vue' })}
              </Button>
            </Stack>
            <Box
              ref={scrollRef}
              role="log"
              aria-label={t('terminal.server_logs', { defaultValue: 'Logs du serveur' })}
              aria-live="off"
              sx={{ minHeight: 240, maxHeight: '60vh', overflowY: 'auto', fontFamily: "'Fira Code', monospace" }}
            >
              {logs.length === 0 ? (
                <Typography color="text.secondary">
                  {t('terminal.no_received_logs', { defaultValue: 'Aucun log reçu dans cette vue.' })}
                </Typography>
              ) : (
                <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
                  {logs.map(entry => (
                    <Box component="li" key={entry.id} sx={{ mb: 1, overflowWrap: 'anywhere' }}>
                      <Typography component="span" variant="caption" color="text.secondary">
                        <time dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleTimeString()}</time>{' '}
                      </Typography>
                      <Typography
                        component="span"
                        variant="body2"
                        sx={{ color: entry.level === 'error' || entry.level === 'critical' ? '#ff5555' : entry.level === 'warning' ? '#ffb74d' : '#a0a0ab', whiteSpace: 'pre-wrap' }}
                      >
                        [{entry.level}]{' '}
                      </Typography>
                      <Typography component="span" variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                        {entry.message}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              {t('terminal.received_history_scope', {
                defaultValue: 'Cette vue conserve au plus 200 lignes reçues. Elles restent consultables après une déconnexion. Vider la vue ne supprime pas les logs du serveur.',
              })}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Stack spacing={2}>
              <TextField label={t('terminal.command_label', { defaultValue: 'Commande serveur' })} value="" disabled fullWidth />
              <Button variant="contained" disabled>
                {t('terminal.execute_command', { defaultValue: 'Exécuter' })}
              </Button>
              <Typography variant="h6">
                {t('terminal.quick_commands', { defaultValue: 'Commandes rapides' })}
              </Typography>
              {quickActions.map(([key, label]) => (
                <Button key={key} variant="outlined" disabled>{t(key, { defaultValue: label })}</Button>
              ))}
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  )
}

export default AethericTerminal
