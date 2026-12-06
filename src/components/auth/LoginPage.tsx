import React, { useState } from 'react'
import {
  Box,
  Paper,
  TextField,
  Button,
  IconButton,
  InputAdornment,
  Typography,
  Alert,
  CircularProgress
} from '@mui/material'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useSnackbar } from 'notistack'
import { Visibility as VisibilityIcon, VisibilityOff as VisibilityOffIcon } from '@mui/icons-material'
import HostingConnection from './HostingConnection'
import CodexRequest from '../common/CodexRequest'
import LanguagePicker from '../common/LanguagePicker'
import { useTranslation } from 'react-i18next'

const LoginPage: React.FC = () => {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(false)
  const { t } = useTranslation()

  const { login } = useAuth()
  const navigate = useNavigate()
  const { enqueueSnackbar } = useSnackbar()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(false)

    try {
      await login(username, password)
      enqueueSnackbar(t('interface.signInSuccess'), { variant: 'success' })
      navigate('/dashboard')
    } catch {
      setError(true)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      sx={{ backgroundColor: 'background.default' }}
    >
      <Paper
        elevation={3}
        sx={{
          p: 4,
          width: '100%',
          maxWidth: 460,
          display: 'flex',
          flexDirection: 'column',
          gap: 2
        }}
      >
        <Typography variant="h4" component="h1" textAlign="center" gutterBottom>
          Ultimate Odycer WebAdmin
        </Typography>

        <Typography variant="body1" textAlign="center" color="text.secondary">
          {t('interface.loginIntro')}
        </Typography>

        <Box sx={{ alignSelf: 'center' }}><LanguagePicker /></Box>
        <HostingConnection />

        <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2 }}>
          <TextField
            fullWidth
            label={t('interface.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            margin="normal"
            autoComplete="username"
          />

          <TextField
            fullWidth
            label={t('interface.password')}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            margin="normal"
            autoComplete="current-password"
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={t(showPassword ? 'interface.hidePassword' : 'interface.showPassword')}
                      onClick={() => setShowPassword((v) => !v)}
                      edge="end"
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />

          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {t('interface.signInError')}
            </Alert>
          )}

          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={isLoading}
            sx={{ mt: 3, mb: 2 }}
          >
            {isLoading ? <CircularProgress size={24} /> : t('interface.signIn')}
          </Button>
          <Button component={RouterLink} to="/reset-password" fullWidth sx={{ mb: 2 }}>
            {t('interface.forgotPassword')}
          </Button>
        </Box>
        <CodexRequest />
      </Paper>
    </Box>
  )
}

export default LoginPage
