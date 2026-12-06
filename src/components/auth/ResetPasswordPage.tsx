import React, { useState } from 'react'

import { Visibility as VisibilityIcon, VisibilityOff as VisibilityOffIcon } from '@mui/icons-material'

import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  TextField,
  Typography,
  IconButton,
  InputAdornment,
} from '@mui/material'

import { Link as RouterLink, useNavigate } from 'react-router-dom'

import { useTranslation } from 'react-i18next'

import { useSnackbar } from 'notistack'

import { apiService } from '../../services/api'

import { getErrorMessage } from '../../utils/errors'

import { getTemporaryAdminPasswordError } from '../../utils/passwordPolicy'

const RESET_DISABLED_CODE = 'PASSWORD_RESET_DELIVERY_NOT_CONFIGURED'

type Step = 'request' | 'confirm'

const getErrorCode = (error: unknown): string | null => {
  const data = (error as { response?: { data?: { code?: unknown } } })?.response?.data
  return data && typeof data.code === 'string' ? data.code : null
}

/**
 * Récupération de mot de passe (routes publiques du serveur Zig :
 * /auth/request_password_reset puis /auth/reset_password).
 *
 * Honnêteté : si le serveur n'a pas de provider de livraison (email/SMTP),
 * il renvoie 503 PASSWORD_RESET_DELIVERY_NOT_CONFIGURED — on l'affiche tel quel
 * au lieu de prétendre qu'un e-mail a été envoyé.
 */
const ResetPasswordPage: React.FC = () => {
  const [step, setStep] = useState<Step>('request')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const { t } = useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const navigate = useNavigate()
  const { enqueueSnackbar } = useSnackbar()

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    setNotice('')
    try {
      const response = await apiService.requestPasswordReset(email.trim())
      setStep('confirm')
      setNotice(
        response.dev_code
          ? `Code de réinitialisation (livraison locale, hors production) : ${response.dev_code}`
          : 'Si un compte correspond à cette adresse, un jeton de réinitialisation a été émis. Saisissez-le ci-dessous.'
      )
    } catch (failure) {
      if (getErrorCode(failure) === RESET_DISABLED_CODE) {
        setError('La récupération de mot de passe est indisponible sur ce serveur : aucun canal de livraison (e-mail/SMTP) n’est configuré. Contactez un administrateur via un canal authentifié.')
      } else {
        setError(getErrorMessage(failure, 'Demande de réinitialisation refusée. Vérifiez l’adresse saisie.'))
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const policyError = getTemporaryAdminPasswordError(password)
    if (policyError) { setError(policyError); return }
    if (password !== confirm) { setError('Les deux mots de passe ne correspondent pas.'); return }
    setIsLoading(true)
    try {
      await apiService.resetPassword(token.trim(), password)
      enqueueSnackbar('Mot de passe mis à jour. Vous pouvez vous connecter.', { variant: 'success' })
      navigate('/login')
    } catch (failure) {
      if (getErrorCode(failure) === RESET_DISABLED_CODE) {
        setError('La réinitialisation est indisponible sur ce serveur : aucun canal de livraison (e-mail/SMTP) n’est configuré. Contactez un administrateur.')
      } else {
        setError(getErrorMessage(failure, 'Jeton invalide ou expiré, ou nouveau mot de passe refusé.'))
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh" sx={{ backgroundColor: 'background.default' }}>
      <Paper elevation={3} sx={{ p: 4, width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h4" component="h1" textAlign="center" gutterBottom>
          Mot de passe oublié
        </Typography>
        <Typography variant="body1" textAlign="center" color="text.secondary">
          {step === 'request'
            ? 'Indiquez l’e-mail du compte administrateur pour demander un jeton de réinitialisation.'
            : 'Saisissez le jeton reçu et votre nouveau mot de passe.'}
        </Typography>

        {notice && <Alert severity="info">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        {step === 'request' ? (
          <Box component="form" onSubmit={handleRequest} sx={{ mt: 1 }}>
            <TextField
              fullWidth
              label="E-mail du compte"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              margin="normal"
              autoComplete="email"
              disabled={isLoading}
            />
            <Button type="submit" fullWidth variant="contained" size="large" disabled={isLoading} sx={{ mt: 2 }}>
              {isLoading ? <CircularProgress size={24} aria-label="Envoi en cours" /> : 'Demander un jeton'}
            </Button>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleConfirm} sx={{ mt: 1 }}>
            <TextField
              fullWidth
              label="Jeton de réinitialisation"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
              margin="normal"
              disabled={isLoading}
            />
            <TextField
              fullWidth
              label="Nouveau mot de passe"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              margin="normal"
              autoComplete="new-password"
              disabled={isLoading}
              helperText="12 caractères minimum, non utilisé auparavant."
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
            <TextField
              fullWidth
              label="Confirmer le nouveau mot de passe"
              type={showConfirm ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              margin="normal"
              autoComplete="new-password"
              disabled={isLoading}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label={t(showConfirm ? 'interface.hidePassword' : 'interface.showPassword')}
                        onClick={() => setShowConfirm((v) => !v)}
                        edge="end"
                      >
                        {showConfirm ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Button type="submit" fullWidth variant="contained" size="large" disabled={isLoading} sx={{ mt: 2 }}>
              {isLoading ? <CircularProgress size={24} aria-label="Mise à jour en cours" /> : 'Réinitialiser le mot de passe'}
            </Button>
            <Button type="button" fullWidth sx={{ mt: 1 }} onClick={() => { setStep('request'); setError(''); setNotice('') }}>
              Demander un nouveau jeton
            </Button>
          </Box>
        )}

        <Button component={RouterLink} to="/login" sx={{ mt: 1 }}>
          Retour à la connexion
        </Button>
      </Paper>
    </Box>
  )
}

export default ResetPasswordPage
