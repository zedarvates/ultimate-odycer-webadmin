import React, { useState } from 'react';
import {
  Box,
  Stepper,
  Step,
  StepLabel,
  Button,
  Typography,
  TextField,
  Paper,
  Grid,
  Switch,
  FormControlLabel,
  InputAdornment,
  IconButton,
  Alert,
} from '@mui/material';
import {
  Storage as DbIcon,
  Dns as ServerIcon,
  Security as LockIcon,
  Visibility,
  VisibilityOff,
  CloudDone as SuccessIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';

const steps = ['Serveur Odycer', 'Base de Données PostgreSQL', 'Sécurité & API'];

const ServerWizard: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const { enqueueSnackbar } = useSnackbar();

  // Configuration State
  const [config, setConfig] = useState({
    serverName: 'Ultimate Odycer Server',
    ip: '0.0.0.0',
    port: 8080,
    dbHost: 'localhost',
    dbPort: 5432,
    dbUser: 'postgres',
    dbPass: '',
    dbName: 'odycer_db',
    dbSsl: true,
    jwtSecret: '',
    licenseKey: '',
  });

  const handleNext = () => {
    setActiveStep((prev) => prev + 1);
  };

  const handleBack = () => {
    setActiveStep((prev) => prev - 1);
  };

  const handleChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setConfig({ ...config, [field]: value });
  };

  const handleFinalize = () => {
    const zigConfig = {
      server: {
        host: config.ip,
        port: Number(config.port),
        server_ip: config.ip,
        server_port: Number(config.port),
        db_host: config.dbHost,
        db_port: Number(config.dbPort),
        db_name: config.dbName,
        db_user: config.dbUser,
        db_password: config.dbPass,
        db_ssl_mode: config.dbSsl ? 'require' : 'disable',
        jwt_secret: config.jwtSecret,
        license_key: config.licenseKey,
      },
    };

    const blob = new Blob([JSON.stringify(zigConfig, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ultimate-odycer-server-config.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    enqueueSnackbar(
      'Configuration exportée. Appliquez-la via le déploiement sécurisé avant de redémarrer.',
      { variant: 'success' },
    );
    handleNext();
  };

  const renderStepContent = (step: number) => {
    switch (step) {
      case 0:
        return (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <ServerIcon color="primary" />
                <Typography variant="h6">Identité du Cluster</Typography>
              </Box>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Nom du Serveur"
                value={config.serverName}
                onChange={handleChange('serverName')}
                variant="outlined"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Adresse IP (Binding)"
                value={config.ip}
                onChange={handleChange('ip')}
                placeholder="0.0.0.0"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Port de Jeu"
                type="number"
                value={config.port}
                onChange={handleChange('port')}
              />
            </Grid>
          </Grid>
        );
      case 1:
        return (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <DbIcon color="primary" />
                <Typography variant="h6">Cœur PostgreSQL</Typography>
              </Box>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <TextField
                fullWidth
                label="Hôte de la Base de Données"
                value={config.dbHost}
                onChange={handleChange('dbHost')}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField
                fullWidth
                label="Port DB"
                type="number"
                value={config.dbPort}
                onChange={handleChange('dbPort')}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Utilisateur"
                value={config.dbUser}
                onChange={handleChange('dbUser')}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Mot de passe"
                type={showPassword ? 'text' : 'password'}
                value={config.dbPass}
                onChange={handleChange('dbPass')}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Nom de la Database"
                value={config.dbName}
                onChange={handleChange('dbName')}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <FormControlLabel
                control={<Switch checked={config.dbSsl} onChange={handleChange('dbSsl')} color="primary" />}
                label="Activer l'encryption SSL/TLS"
              />
            </Grid>
          </Grid>
        );
      case 2:
        return (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <LockIcon color="primary" />
                <Typography variant="h6">Sécurité des Portes</Typography>
              </Box>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                label="JWT Secret (Clé de session)"
                value={config.jwtSecret}
                onChange={handleChange('jwtSecret')}
                helperText="Utilisée pour signer les tokens d'accès admin."
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Clé de licence serveur"
                value={config.licenseKey}
                onChange={handleChange('licenseKey')}
                type="password"
              />
            </Grid>
          </Grid>
        );
      default:
        return null;
    }
  };

  return (
    <Box sx={{ width: '100%', p: 4 }} className="page-transition">
      <Paper elevation={0} sx={{ p: 4, borderRadius: 4, bgcolor: 'rgba(10, 10, 15, 0.4)', border: '1px solid rgba(255,255,255,0.05)' }}>
        <Typography variant="h4" fontWeight="bold" gutterBottom className="gradient-text">
          Configuration de l'Instance
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
          Générez une configuration Odycer V2 à appliquer par votre canal de déploiement sécurisé.
        </Typography>

        <Stepper activeStep={activeStep} sx={{ mb: 6 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {activeStep === steps.length ? (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <SuccessIcon sx={{ fontSize: 80, color: 'success.main', mb: 2 }} />
            <Typography variant="h5" gutterBottom>Configuration Validée !</Typography>
            <Typography variant="body1" color="text.secondary" mb={4}>
              Le fichier de configuration a été exporté. Déployez-le sur le serveur,
              puis redémarrez l’instance depuis votre procédure d’exploitation.
            </Typography>
            <Button variant="contained" href="/dashboard" className="shimmer-bg">
              Aller au Dashboard
            </Button>
          </Box>
        ) : (
          <Box>
            <Box sx={{ minHeight: '300px', mb: 4 }}>
              {renderStepContent(activeStep)}
            </Box>
            {activeStep === steps.length - 1 && (
              <Alert severity="warning" sx={{ mb: 3 }}>
                Le fichier exporté contient des secrets de connexion. Stockez-le dans
                le gestionnaire de secrets du déploiement et ne le versionnez jamais.
              </Alert>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
              <Button disabled={activeStep === 0} onClick={handleBack} variant="outlined">
                Précédent
              </Button>
              {activeStep === steps.length - 1 ? (
                <Button variant="contained" onClick={handleFinalize} className="shimmer-bg">
                  Exporter la configuration
                </Button>
              ) : (
                <Button variant="contained" onClick={handleNext}>
                  Suivant
                </Button>
              )}
            </Box>
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default ServerWizard;
