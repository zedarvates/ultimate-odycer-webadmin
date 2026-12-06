import React from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  FormControlLabel,
  Paper,
  Divider,
  Alert,
} from '@mui/material';
import {
  NotificationsActive as AlertIcon,
  Send as SendIcon,
  Warning as CriticalIcon,
  Email as EmailIcon,
  Chat as DiscordIcon,
  Work as SlackIcon,
} from '@mui/icons-material';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { apiService } from '../../services/api';

export const NotificationAlertsHub: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();

  // Queries
  const { data: channelsData, isError: channelsError } = useQuery({
    queryKey: ['notification-channels'],
    queryFn: () => apiService.getNotificationChannels(),
  });

  const { data: eventsData, isError: eventsError } = useQuery({
    queryKey: ['notification-events'],
    queryFn: () => apiService.getNotificationEvents(),
  });

  // Mutations
  const testMutation = useMutation({
    mutationFn: (chanId: string) => apiService.testNotificationChannel(chanId),
    onSuccess: () => {
      enqueueSnackbar('Notification de test envoyée avec succès au Webhook !', { variant: 'success' });
    },
    onError: () => {
      enqueueSnackbar('Envoi impossible : aucun fournisseur de notifications n’est opérationnel.', { variant: 'error' });
    },
  });

  const channels = channelsData?.channels || [];
  const events = eventsData?.events || [];

  const getChannelIcon = (type: string) => {
    switch (type) {
      case 'discord': return <DiscordIcon sx={{ color: '#5865F2' }} />;
      case 'slack': return <SlackIcon sx={{ color: '#E01E5A' }} />;
      case 'email': return <EmailIcon sx={{ color: '#ff9800' }} />;
      default: return <AlertIcon />;
    }
  };

  const getSeverityChip = (severity: string) => {
    switch (severity) {
      case 'critical': return <Chip label="Critique" size="small" color="error" />;
      case 'warning': return <Chip label="Avertissement" size="small" color="warning" />;
      default: return <Chip label="Info" size="small" color="info" />;
    }
  };

  return (
    <Box className="page-transition">
      <Typography variant="h5" fontWeight="bold" className="gradient-text" mb={1}>
        Hub d'Alertes & Notifications Temps Réel (Discord / Slack / SMTP)
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Configuration des Webhooks d'urgence pour le dispatch automatique des événements de modération, failles de sécurité et incidents serveurs.
      </Typography>

      {channelsError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Canaux de notification indisponibles. Aucun webhook d’exemple n’est affiché.
        </Alert>
      )}
      {eventsError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Historique de livraison indisponible. Aucun événement n’a été substitué.
        </Alert>
      )}

      <Grid container spacing={3} mb={4}>
        {/* Webhook Channels Management */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" fontWeight="bold" mb={2} display="flex" alignItems="center" gap={1}>
                <AlertIcon color="primary" /> Canaux Webhooks & Notification
              </Typography>

              <Box display="flex" flexDirection="column" gap={2}>
                {channels.map((chan) => (
                  <Paper key={chan.id} sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1.5}>
                      <Box display="flex" alignItems="center" gap={1.5}>
                        {getChannelIcon(chan.type)}
                        <Box>
                          <Typography variant="subtitle2" fontWeight="bold">{chan.name}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                            {chan.webhookUrl}
                          </Typography>
                        </Box>
                      </Box>
                      <FormControlLabel
                        control={<Switch defaultChecked={chan.enabled} color="primary" />}
                        label=""
                      />
                    </Box>

                    <Divider sx={{ my: 1.5, opacity: 0.1 }} />

                    <Box display="flex" justifyContent="space-between" alignItems="center">
                      <Box display="flex" gap={0.5} flexWrap="wrap">
                        {chan.subscribedEvents.map((evt) => (
                          <Chip key={evt} label={evt} size="small" variant="outlined" />
                        ))}
                      </Box>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<SendIcon />}
                        disabled={testMutation.isPending}
                        onClick={() => testMutation.mutate(chan.id)}
                      >
                        Tester l'envoi
                      </Button>
                    </Box>
                  </Paper>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Live Dispatched Alerts Log */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" fontWeight="bold" mb={2} display="flex" alignItems="center" gap={1}>
                <CriticalIcon color="error" /> Historique des Alertes Déclenchées
              </Typography>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: 'text.secondary' }}>Sévérité</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Événement</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Horodatage</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {events.map((evt) => (
                      <TableRow key={evt.id}>
                        <TableCell>{getSeverityChip(evt.severity)}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight="bold">{evt.title}</Typography>
                          <Typography variant="caption" color="text.secondary" display="block">{evt.message}</Typography>
                        </TableCell>
                        <TableCell><Typography variant="caption">{new Date(evt.timestamp).toLocaleTimeString()}</Typography></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default NotificationAlertsHub;
