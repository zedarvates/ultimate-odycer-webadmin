import React from 'react'
import { Alert, Box, Button, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import apiService from '../../services/api'

interface ObservedWeatherEvent {
  id: number
  type: string
  intensity: number
  duration_ms: number
  active: boolean
}

// Validate the fields this view consumes from game/weather.zig::WeatherEvent.
// A TypeScript API annotation alone cannot validate the received JSON.
function readEvents(payload: unknown): ObservedWeatherEvent[] {
  if (!Array.isArray(payload)) throw new Error('Invalid weather event response')
  const ids = new Set<number>()
  return payload.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Invalid weather event')
    const event = value as Record<string, unknown>
    if (
      typeof event.id !== 'number' || !Number.isInteger(event.id) || event.id < 0 || event.id > 0xffffffff ||
      ids.has(event.id) ||
      typeof event.type !== 'string' || !event.type.trim() ||
      typeof event.intensity !== 'number' || !Number.isFinite(event.intensity) || event.intensity < 0 ||
      typeof event.duration_ms !== 'number' || !Number.isInteger(event.duration_ms) || event.duration_ms < 0 || event.duration_ms > 0xffffffff ||
      typeof event.active !== 'boolean'
    ) throw new Error('Invalid weather event')
    ids.add(event.id)
    return { id: event.id, type: event.type, intensity: event.intensity, duration_ms: event.duration_ms, active: event.active }
  })
}

const EventManager: React.FC = () => {
  const events = useQuery({
    queryKey: ['observed-weather-events'],
    queryFn: async () => readEvents(await apiService.getActiveEvents()),
    refetchInterval: 10_000,
    retry: false,
  })
  const activeEvents = events.data?.filter(event => event.active) ?? []

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" component="h1" gutterBottom>Événements mondiaux</Typography>
      {/* Scaffolding / Proxy: world-template execution and cancellation are unavailable. */}
      <Alert severity="info" sx={{ mb: 2 }}>
        Le déclenchement et l’annulation des événements mondiaux sont indisponibles. La lecture présente les événements météo observés.
      </Alert>
      <Stack direction="row" spacing={2} sx={{ mb: 3 }} useFlexGap flexWrap="wrap">
        <Button variant="contained" disabled>Déclencher un événement</Button>
        <Button variant="outlined" disabled>Annuler un événement</Button>
      </Stack>
      {events.isPending && <Typography role="status">Chargement des événements…</Typography>}
      {events.isError && <Alert severity="error" action={
        <Button onClick={() => void events.refetch()} disabled={events.isFetching}>Réessayer</Button>
      }>Lecture des événements indisponible. Réessayez pour obtenir un état actuel.</Alert>}
      {events.isSuccess && <>
        <Chip label={`${activeEvents.length} événement(s) actif(s) observé(s)`} sx={{ mb: 2 }} />
        {activeEvents.length === 0
          ? <Typography color="text.secondary">Aucun événement actif dans la réponse du serveur.</Typography>
          : <List>{activeEvents.map(event => (
            <ListItem key={event.id} divider>
              <ListItemText
                primary={`${event.type} · #${event.id}`}
                secondary={`Durée prévue : ${event.duration_ms / 1000} s · Intensité observée : ${event.intensity}`}
              />
            </ListItem>
          ))}</List>}
      </>}
    </Box>
  )
}

export default EventManager
