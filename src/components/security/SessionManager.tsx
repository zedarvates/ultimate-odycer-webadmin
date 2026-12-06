import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Tooltip,
  Button,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
} from '@mui/material';
import {
  Devices as DeviceIcon,
  Delete as DeleteIcon,
  CheckCircle as ActiveIcon,
  PersonAdd as PersonAddIcon,
  Security as AdminIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import apiService from '../../services/api';
import type { AuthSession, User } from '../../types/api';
import { USER_ROLES } from '../../types/api';
import {
  MAX_ADMIN_PASSWORD_LENGTH,
  MIN_ADMIN_PASSWORD_LENGTH,
  getTemporaryAdminPasswordError,
} from '../../utils/passwordPolicy';

const SessionManager: React.FC = () => {
  const [tab, setTab] = useState(0);
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [createUserOpen, setCreateUserOpen] = useState(false);

  // Form state for creating new admin
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<string>(USER_ROLES.ADMIN);
  const [creatingUser, setCreatingUser] = useState(false);

  const { enqueueSnackbar } = useSnackbar();

  useEffect(() => {
    let active = true;

    void apiService.getSessions()
      .then((response) => {
        if (active) setSessions(response.sessions);
      })
      .catch((error: unknown) => {
        console.error('Failed to fetch sessions:', error);
      });

    void apiService.getAdminUsers()
      .then((users) => {
        if (active) setAdminUsers(users);
      })
      .catch((error: unknown) => {
        console.error('Failed to fetch admin users:', error);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiService.revokeSession(sessionId);
      setSessions(current => current.filter(session => session.id !== sessionId));
      enqueueSnackbar('Session révoquée avec succès.', { variant: 'info' });
    } catch (error) {
      console.error('Failed to revoke session:', error);
    }
  };

  const handleCreateUser = async () => {
    if (creatingUser) return;
    if (!newUsername.trim()) {
      enqueueSnackbar('Le nom d\'utilisateur est obligatoire.', { variant: 'error' });
      return;
    }

    const passwordError = getTemporaryAdminPasswordError(newPassword);
    if (passwordError) {
      enqueueSnackbar(passwordError, { variant: 'error' });
      return;
    }

    setCreatingUser(true);
    try {
      await apiService.createAdminUser({
        username: newUsername.trim(),
        email: newEmail,
        password: newPassword,
        role: newRole,
      });

      enqueueSnackbar(`Compte admin '${newUsername}' créé avec succès !`, { variant: 'success' });

      setAdminUsers(prev => [
        ...prev,
        {
          id: Date.now(),
          username: newUsername,
          email: newEmail || `${newUsername}@odycer.io`,
          role: newRole as User['role'],
          created_at: new Date().toISOString(),
          last_login: 'Jamais',
        },
      ]);

      setCreateUserOpen(false);
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
    } catch {
      enqueueSnackbar('Erreur lors de la création du compte administrateur.', { variant: 'error' });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      await apiService.deleteAdminUser(id);
      setAdminUsers(prev => prev.filter(u => u.id !== id));
      enqueueSnackbar('Compte administrateur supprimé.', { variant: 'info' });
    } catch {
      enqueueSnackbar('Erreur lors de la suppression.', { variant: 'error' });
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="bold" className="gradient-text">
            Sécurité, Sessions & Administrateurs
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Gérez les privilèges d'accès RBAC, créez des comptes administrateurs et surveillez les sessions actives.
          </Typography>
        </Box>
        {tab === 1 && (
          <Button
            variant="contained"
            color="primary"
            startIcon={<PersonAddIcon />}
            onClick={() => setCreateUserOpen(true)}
          >
            Créer un Administrateur
          </Button>
        )}
      </Box>

      <Paper sx={{ mb: 3, borderRadius: 2 }}>
        <Tabs value={tab} onChange={(_, val) => setTab(val)} indicatorColor="primary" textColor="primary">
          <Tab icon={<DeviceIcon />} label="Sessions Appareils" iconPosition="start" />
          <Tab icon={<AdminIcon />} label="Comptes Administrateurs & Rôles" iconPosition="start" />
        </Tabs>
      </Paper>

      {/* TAB 0: SESSIONS */}
      {tab === 0 && (
        <Card sx={{ bgcolor: 'rgba(30, 30, 35, 0.5)', backdropFilter: 'blur(10px)', borderRadius: 4 }}>
          <CardContent>
            <TableContainer component={Paper} sx={{ bgcolor: 'transparent', boxShadow: 'none' }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Appareil / Navigateur</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Adresse IP</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Dernière Activité</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Statut</TableCell>
                    <TableCell align="right" sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sessions.map((session) => (
                    <TableRow key={session.id} sx={{ '&:hover': { bgcolor: 'rgba(255,255,255,0.02)' } }}>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={2}>
                          <DeviceIcon color="primary" />
                          <Box>
                            <Typography variant="body2" fontWeight="bold">
                              {session.user_agent.split(' ')[0]}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {session.user_agent}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{session.ip}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {new Date(session.last_active).toLocaleString()}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {session.is_current ? (
                          <Chip
                            label="Session Actuelle"
                            size="small"
                            color="success"
                            icon={<ActiveIcon />}
                            sx={{ fontWeight: 'bold' }}
                          />
                        ) : (
                          <Chip label="Active" size="small" variant="outlined" />
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {!session.is_current && (
                          <Tooltip title="Révoquer la session">
                            <IconButton
                              color="error"
                              size="small"
                              onClick={() => handleRevokeSession(session.id)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* TAB 1: ADMIN USERS */}
      {tab === 1 && (
        <Card sx={{ bgcolor: 'rgba(30, 30, 35, 0.5)', backdropFilter: 'blur(10px)', borderRadius: 4 }}>
          <CardContent>
            <TableContainer component={Paper} sx={{ bgcolor: 'transparent', boxShadow: 'none' }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Nom d'Utilisateur</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Email</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Rôle Privilege (RBAC)</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Dernière Connexion</TableCell>
                    <TableCell align="right" sx={{ color: 'text.secondary', fontWeight: 'bold' }}>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {adminUsers.map((u) => (
                    <TableRow key={u.id} sx={{ '&:hover': { bgcolor: 'rgba(255,255,255,0.02)' } }}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="bold">{u.username}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">{u.email || '-'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={u.role.toUpperCase()}
                          size="small"
                          color={u.role === 'super_admin' ? 'error' : u.role === 'admin' ? 'primary' : 'info'}
                          sx={{ fontWeight: 'bold' }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {u.last_login ? new Date(u.last_login).toLocaleString() : 'Jamais'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        {u.role !== 'super_admin' && (
                          <IconButton size="small" color="error" onClick={() => handleDeleteUser(u.id)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* DIALOG CREATE ADMIN USER */}
      <Dialog open={createUserOpen} onClose={() => setCreateUserOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 'bold' }}>🔑 Créer un Nouveau Compte Administrateur</DialogTitle>
        <DialogContent dividers>
          <TextField
            fullWidth
            label="Nom d'utilisateur"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="ex: operator_alpha"
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            label="Adresse Email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="ex: operator@odycer.io"
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            required
            type="password"
            label="Mot de passe temporaire"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            inputProps={{
              minLength: MIN_ADMIN_PASSWORD_LENGTH,
              maxLength: MAX_ADMIN_PASSWORD_LENGTH,
            }}
            helperText={`${MIN_ADMIN_PASSWORD_LENGTH}-${MAX_ADMIN_PASSWORD_LENGTH} caractères. Les mots de passe par défaut sont refusés.`}
            sx={{ mb: 2 }}
          />
          <TextField
            select
            fullWidth
            label="Rôle & Niveau de Privilège (RBAC)"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
          >
            <MenuItem value={USER_ROLES.SUPER_ADMIN}>👑 Super Admin (Accès Total & Gestion Clés)</MenuItem>
            <MenuItem value={USER_ROLES.ADMIN}>🛡️ Admin (Gestion Serveur, Mondes, Config)</MenuItem>
            <MenuItem value={USER_ROLES.MODERATOR}>⚖️ Modérateur (Ban, Sanctions & Support)</MenuItem>
            <MenuItem value={USER_ROLES.VIEWER}>👁️ Viewer (Consultation & Audits)</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setCreateUserOpen(false)}>Annuler</Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleCreateUser}
            disabled={creatingUser}
          >
            {creatingUser ? 'Création...' : "Créer l'Administrateur"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SessionManager;
