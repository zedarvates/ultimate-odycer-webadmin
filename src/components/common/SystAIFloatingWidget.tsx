import React, { useState, useEffect, useRef } from 'react'
import {
  Box,
  Paper,
  Typography,
  IconButton,
  TextField,
  Button,
  Chip,
  Collapse,
  Badge,
  Tooltip
} from '@mui/material'
import {
  Psychology as SystAIIcon,
  Minimize as MinimizeIcon,
  Send as SendIcon,
  Settings as SettingsIcon,
  Computer as LocalIcon
} from '@mui/icons-material'
import { apiService } from '../../services/api'

interface ChatMessage {
  id: string
  sender: 'user' | 'systai' | 'system'
  text: string
  timestamp: string
}


const AI_DISCLOSURE = 'Vous échangez avec SystAI, un assistant utilisant une intelligence artificielle. Vérifiez toute action sensible avant de l’appliquer.'

export const SystAIFloatingWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false)
  const [showSettings, setShowSettings] = useState<boolean>(false)

  const [inputText, setInputText] = useState('')
  const [pending, setPending] = useState(false)
  const requestInFlight = useRef(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Chat History
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem('systai_chat_history')
    if (saved) {
      try {
        return JSON.parse(saved)
      } catch {
        localStorage.removeItem('systai_chat_history')
      }
    }
    return [
      {
        id: '1',
        sender: 'systai',
        text: 'Posez une question sur le serveur. SystAI répond avec le moteur local et les statistiques disponibles.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]
  })

  useEffect(() => {
    localStorage.setItem('systai_chat_history', JSON.stringify(messages))
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSendMessage = async () => {
    const query = inputText.trim()
    if (!query || requestInFlight.current) return
    requestInFlight.current = true
    setPending(true)
    const message = (sender: ChatMessage['sender'], text: string): ChatMessage => ({
      id: crypto.randomUUID(),
      sender,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    })
    setMessages(prev => [...prev, message('user', query)])
    setInputText('')

    try {
      const response = await apiService.post('/admin/systai/', { query })
      const replyText = response.data?.response
      if (typeof replyText !== 'string' || !replyText.trim()) throw new Error('Réponse SystAI invalide')
      setMessages(prev => [...prev, message('systai', replyText)])
    } catch {
      setMessages(prev => [...prev, message('system',
        'SystAI est indisponible. Vérifiez le moteur local et le modèle configuré sur le serveur.')])
    } finally {
      requestInFlight.current = false
      setPending(false)
    }
  }

  return (
    <>
      {/* FLOATING ACTION SWITCH / BUTTON (Bottom Right) */}
      {!isOpen && (
        <Tooltip
          title="Ouvrir l'Assistant LLM SystAI"
          placement="left"
          slotProps={{ popper: { sx: { zIndex: (theme) => theme.zIndex.speedDial } } }}
        >
          <Badge badgeContent="LLM" color="success" sx={{
            position: 'fixed', bottom: 24, right: 24, zIndex: (theme) => theme.zIndex.speedDial,
          }}>
            <Button
              variant="contained"
              aria-label="Ouvrir l’Assistant LLM SystAI"
              onClick={() => setIsOpen(true)}
              sx={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                minWidth: 0,
                background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
                boxShadow: '0 0 20px rgba(5, 150, 105, 0.6)',
                '&:hover': {
                  transform: 'scale(1.08)',
                  boxShadow: '0 0 30px rgba(56, 189, 248, 0.8)'
                },
                transition: 'all 0.3s ease'
              }}
            >
              <SystAIIcon sx={{ fontSize: 32, color: '#fff' }} />
            </Button>
          </Badge>
        </Tooltip>
      )}

      {/* FLOATING CHAT WINDOW */}
      {isOpen && (
        <Paper
          elevation={12}
          sx={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            width: { xs: '90vw', sm: 440 },
            height: 620,
            zIndex: (theme) => theme.zIndex.speedDial,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 3,
            overflow: 'hidden',
            bgcolor: '#0f172a',
            border: '1px solid #0284c7',
            boxShadow: '0 20px 40px rgba(0,0,0,0.8)'
          }}
        >
          {/* Header Bar */}
          <Box
            sx={{
              p: 1.5,
              px: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, #065f46 0%, #0f172a 100%)',
              borderBottom: '1px solid #1e293b'
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <SystAIIcon sx={{ color: '#34d399', fontSize: 26 }} />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#f8fafc', lineHeight: 1.2 }}>
                  SystAI Assistant LLM
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.8, mt: 0.2 }}>
                  <Chip
                    icon={<LocalIcon style={{ fontSize: 12, color: '#4ade80' }} />}
                    label="Moteur local"
                    size="small"
                    sx={{ height: 18, fontSize: '0.65rem', bgcolor: '#1e293b', color: '#4ade80' }}
                  />
                  <Chip
                    label="Interaction IA"
                    size="small"
                    sx={{ height: 18, fontSize: '0.65rem', bgcolor: '#422006', color: '#fbbf24' }}
                  />
                </Box>
              </Box>
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <IconButton aria-label="Configurer SystAI" size="small" onClick={() => setShowSettings(!showSettings)} sx={{ color: showSettings ? '#38bdf8' : '#94a3b8' }}>
                <SettingsIcon fontSize="small" />
              </IconButton>
              <IconButton aria-label="Réduire SystAI" size="small" onClick={() => setIsOpen(false)} sx={{ color: '#94a3b8' }}>
                <MinimizeIcon fontSize="small" />
              </IconButton>
            </Box>
          </Box>

          <Box role="note" sx={{ px: 2, py: 0.8, bgcolor: '#172554', borderBottom: '1px solid #1e3a8a' }}>
            <Typography variant="caption" sx={{ color: '#bfdbfe', lineHeight: 1.35 }}>
              {AI_DISCLOSURE}
            </Typography>
          </Box>

          {/* Collapsible Settings Control Panel */}
          <Collapse in={showSettings}>
            <Box sx={{ p: 2, bgcolor: '#1e293b', borderBottom: '1px solid #334155', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Typography variant="caption" sx={{ color: '#38bdf8', fontWeight: 'bold' }}>
                Configuration côté serveur
              </Typography>
              <Typography variant="body2" sx={{ color: '#e2e8f0' }}>
                Configurez l’URL du moteur local avec UO_SUPPORT_LLM_URL et son modèle avec UO_SYSTAI_LLM_MODEL, puis redémarrez le serveur de jeu.
              </Typography>
            </Box>
          </Collapse>

          {/* Messages Conversation Area */}
          <Box sx={{ flexGrow: 1, p: 2, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, bgcolor: '#0f172a' }}>
            {messages.map(msg => (
              <Box
                key={msg.id}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start'
                }}
              >
                <Paper
                  sx={{
                    p: 1.5,
                    maxWidth: '85%',
                    bgcolor: msg.sender === 'user' ? '#0284c7' : '#1e293b',
                    color: '#f8fafc',
                    borderRadius: msg.sender === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                    border: msg.sender === 'systai' ? '1px solid #065f46' : 'none'
                  }}
                >
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-line', fontSize: '0.85rem' }}>
                    {msg.text}
                  </Typography>
                </Paper>
                <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.65rem', mt: 0.3, px: 0.5 }}>
                  {msg.timestamp}
                </Typography>
              </Box>
            ))}
            <div ref={chatEndRef} />
          </Box>

          {/* Bottom Input Area */}
          <Box sx={{ p: 1.5, bgcolor: '#0f172a', display: 'flex', gap: 1, borderTop: '1px solid #1e293b' }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Posez une question sur le serveur…"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleSendMessage()
              }}
              sx={{
                input: { color: '#fff', fontSize: '0.85rem' },
                bgcolor: '#1e293b',
                borderRadius: 1
              }}
            />
            <Button variant="contained" color="success" aria-label="Envoyer à SystAI" disabled={pending || !inputText.trim()} onClick={() => void handleSendMessage()} sx={{ minWidth: 44, p: 0 }}>
              <SendIcon fontSize="small" />
            </Button>
          </Box>
        </Paper>
      )}
    </>
  )
}
export default SystAIFloatingWidget
