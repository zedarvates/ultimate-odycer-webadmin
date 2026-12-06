import React from 'react';
import { Box, Typography, Card, CardContent, Divider, Breadcrumbs, Link, Chip } from '@mui/material';
import { useParams } from 'react-router-dom';

const ModulePlaceholder: React.FC = () => {
  const { moduleName } = useParams<{ moduleName: string }>();
  
  // Format the name for display
  const displayName = moduleName 
    ? moduleName.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
    : 'Module';

  return (
    <Box>
      <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 2 }}>
        <Link underline="hover" color="inherit" href="/dashboard">
          Admin
        </Link>
        <Typography color="text.primary">{displayName}</Typography>
      </Breadcrumbs>

      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1" className="gradient-text">
          {displayName}
        </Typography>
        <Chip label="Module en Développement" color="warning" variant="outlined" />
      </Box>

      <Card className="premium-card">
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Interface de Contrôle : {displayName}
          </Typography>
          <Typography variant="body1" paragraph>
            Ce module est actuellement en cours d'intégration depuis le système <strong>Stitch</strong>.
          </Typography>
          <Divider sx={{ my: 2 }} />
          <Box 
            sx={{ 
              height: 400, 
              bgcolor: 'rgba(0,0,0,0.2)', 
              display: 'flex', 
              flexDirection: 'column',
              justifyContent: 'center', 
              alignItems: 'center',
              borderRadius: 2,
              border: '1px dashed rgba(255,255,255,0.1)'
            }}
          >
            <Typography variant="h5" color="text.secondary" gutterBottom>
              Référence : {moduleName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              L'interface haute-fidélité sera portée prochainement.
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default ModulePlaceholder;
