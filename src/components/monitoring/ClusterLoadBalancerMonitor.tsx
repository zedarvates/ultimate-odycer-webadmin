import React from 'react';
import { Box, Chip, Paper, Typography } from '@mui/material';
import BalanceIcon from '@mui/icons-material/Balance';

export const ClusterLoadBalancerMonitor: React.FC = () => (
  <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(245, 158, 11, 0.35)' }}>
    <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} mb={2}>
      <Box display="flex" alignItems="center" gap={1.5}>
        <BalanceIcon sx={{ color: '#f59e0b' }} />
        <Typography variant="h6" fontWeight="bold" color="#fff">
          Équilibreur de charge cluster
        </Typography>
      </Box>
      <Chip label="Indisponible" size="small" color="warning" variant="outlined" />
    </Box>
    <Typography color="text.secondary">
      Aucun collecteur de nœuds ni contrat d’équilibrage multi-zones n’est connecté à cette instance. Le WebAdmin n’affiche donc aucune charge, capacité ou recommandation simulée.
    </Typography>
  </Paper>
);

export default ClusterLoadBalancerMonitor;
