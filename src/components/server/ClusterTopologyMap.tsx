import React from 'react';
import { Box, Chip, Paper, Typography } from '@mui/material';
import { Hub } from '@mui/icons-material';

export const ClusterTopologyMap: React.FC = () => (
  <Box p={3}>
    <Typography variant="h4" fontWeight="bold" gutterBottom display="flex" alignItems="center" gap={1}>
      <Hub color="primary" fontSize="large" /> Topologie du cluster
    </Typography>
    <Paper variant="outlined" sx={{ p: 3, mt: 2, borderColor: 'rgba(245, 158, 11, 0.45)', bgcolor: 'rgba(245, 158, 11, 0.06)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2}>
        <Typography variant="h6">Inventaire multi-nœuds</Typography>
        <Chip label="Indisponible" size="small" color="warning" variant="outlined" />
      </Box>
      <Typography color="text.secondary" mt={1.5}>
        Cette instance ne fournit aucune topologie mesurée. Aucun nœud, port, nombre de joueurs ou handoff réseau n’est inventé par l’interface.
      </Typography>
    </Paper>
  </Box>
);

export default ClusterTopologyMap;
