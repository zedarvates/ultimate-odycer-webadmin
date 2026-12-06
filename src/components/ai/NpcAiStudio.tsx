import React, { useState } from 'react';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  CircularProgress,
  List,
  ListItem,
  ListItemButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Psychology as AiIcon } from '@mui/icons-material';

import { useNpcAgentDetail, useNpcAgentsPage } from '../../hooks/useNpcAgents';
import { useNpcAgentsRealtime } from '../../hooks/useNpcAgentsRealtime';
import {
  npcAgentsService,
  type NpcAgentsService,
} from '../../services/npcAgents';

interface NpcAiStudioProps {
  service?: NpcAgentsService;
}

const NpcRealtimeSync: React.FC = () => {
  useNpcAgentsRealtime();
  return null;
};

export const NpcAiStudio: React.FC<NpcAiStudioProps> = ({
  service = npcAgentsService,
}) => {
  const [after, setAfter] = useState<string | undefined>();
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [factionInput, setFactionInput] = useState('');
  const [templateInput, setTemplateInput] = useState('');
  const [filters, setFilters] = useState<{ faction_id?: string; template_id?: string }>({});
  const query = useNpcAgentsPage({ limit: 50, after, ...filters }, service);
  const detailQuery = useNpcAgentDetail(selectedEntityId, service);

  const applyFilters = () => {
    const factionId = factionInput.trim();
    const templateId = templateInput.trim();
    setFilters({
      ...(factionId ? { faction_id: factionId } : {}),
      ...(templateId ? { template_id: templateId } : {}),
    });
    setAfter(undefined);
    setSelectedEntityId(null);
  };

  const resetFilters = () => {
    setFactionInput('');
    setTemplateInput('');
    setFilters({});
    setAfter(undefined);
    setSelectedEntityId(null);
  };

  return (
    <Box p={3}>
      {service === npcAgentsService && <NpcRealtimeSync />}
      <Typography
        variant="h4"
        fontWeight="bold"
        gutterBottom
        display="flex"
        alignItems="center"
        gap={1}
      >
        <AiIcon color="primary" fontSize="large" /> PNJ AI & Neural Dialogue Studio
      </Typography>

      <Paper
        component="form"
        variant="outlined"
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
        sx={{ mt: 2, p: 2 }}
      >
        <Stack spacing={1.5}>
          <Typography variant="overline" color="text.secondary">
            Filtrage autoritatif · correspondance exacte
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr)',
                lg: 'minmax(0, 1fr) minmax(0, 1fr) auto auto',
              },
              gap: 1.5,
              alignItems: 'center',
            }}
          >
            <TextField
              label="Faction PNJ"
              value={factionInput}
              onChange={(event) => setFactionInput(event.target.value)}
              placeholder="city-watch"
              size="small"
              slotProps={{ htmlInput: { maxLength: 64 } }}
              fullWidth
            />
            <TextField
              label="Template PNJ"
              value={templateInput}
              onChange={(event) => setTemplateInput(event.target.value)}
              placeholder="probe-guard"
              size="small"
              slotProps={{ htmlInput: { maxLength: 64 } }}
              fullWidth
            />
            <Button type="submit" variant="contained" sx={{ whiteSpace: 'nowrap' }}>
              Appliquer les filtres
            </Button>
            <Button type="button" variant="text" onClick={resetFilters} sx={{ whiteSpace: 'nowrap' }}>
              Réinitialiser les filtres
            </Button>
          </Box>
        </Stack>
      </Paper>

      {query.isPending && (
        <Stack direction="row" spacing={2} alignItems="center" mt={2}>
          <CircularProgress size={24} />
          <Typography>Chargement du registre ECS PNJ…</Typography>
        </Stack>
      )}

      {query.isError && (
        <Alert severity="warning" role="alert" sx={{ mt: 2 }}>
          <AlertTitle>Runtime PNJ indisponible</AlertTitle>
          La liste autoritaire n’a pas pu être chargée. Aucune donnée de démonstration n’est
          affichée.
        </Alert>
      )}

      {query.data && (
        <>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" mt={2}>
            <Chip label={`${query.data.total_count} entités ECS`} color="success" />
            <Chip label="Source : ecs_npc_components" variant="outlined" />
            <Chip label={`Génération ${query.data.generation}`} variant="outlined" />
            <Chip label="LLM non raccordé" color="warning" variant="outlined" />
            <Chip label="Mutations désactivées" variant="outlined" />
          </Stack>

          {query.data.items.length === 0 ? (
            <Typography mt={3}>Aucune entité PNJ dans le snapshot ECS courant.</Typography>
          ) : (
            <List sx={{ mt: 2 }} aria-label="Entités PNJ autoritaires">
              {query.data.items.map((item) => (
                <ListItem key={item.entity_id} divider disablePadding>
                  <ListItemButton
                    selected={selectedEntityId === item.entity_id}
                    aria-label={`Ouvrir le détail de ${item.name}`}
                    onClick={() => setSelectedEntityId(item.entity_id)}
                  >
                    <Stack spacing={0.75}>
                      <Typography fontWeight={600}>{item.name}</Typography>
                      <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                        <Chip label={item.template_id} size="small" variant="outlined" />
                        <Typography variant="body2" color="text.secondary">
                          EntityId {item.entity_id}
                        </Typography>
                      </Stack>
                    </Stack>
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          )}

          <Button
            variant="outlined"
            disabled={!query.data.has_more || query.data.next_after === null || query.isFetching}
            onClick={() => {
              if (query.data.next_after !== null) setAfter(query.data.next_after);
            }}
          >
            Page suivante
          </Button>

          {selectedEntityId !== null && detailQuery.isPending && (
            <Stack direction="row" spacing={2} alignItems="center" mt={3}>
              <CircularProgress size={22} />
              <Typography>Chargement du détail PNJ…</Typography>
            </Stack>
          )}

          {selectedEntityId !== null && detailQuery.isError && (
            <Alert severity="warning" sx={{ mt: 3 }}>
              <AlertTitle>Détail PNJ indisponible</AlertTitle>
              La fiche autoritaire n’a pas pu être chargée.
            </Alert>
          )}

          {detailQuery.data && (
            <Paper
              component="section"
              aria-label={`Détail PNJ ${detailQuery.data.item.name}`}
              variant="outlined"
              sx={{ mt: 3, p: 3 }}
            >
              <Stack spacing={1.5}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                  <Typography variant="h6">{detailQuery.data.item.name}</Typography>
                  <Button size="small" onClick={() => setSelectedEntityId(null)}>
                    Fermer le détail
                  </Button>
                </Stack>
                <Typography>Template : {detailQuery.data.item.template_id}</Typography>
                <Typography>EntityId : {detailQuery.data.item.entity_id}</Typography>
                <Typography>Faction : {detailQuery.data.item.faction_id}</Typography>
                <Typography>Planning : {detailQuery.data.item.schedule}</Typography>
                <Chip label="Lecture seule — source ECS" size="small" color="info" variant="outlined" />
              </Stack>
            </Paper>
          )}
        </>
      )}
    </Box>
  );
};

export default NpcAiStudio;
