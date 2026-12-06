import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import { CssBaseline } from '@mui/material'
import { SnackbarProvider } from 'notistack'
import './index.css'
import './styles/premium.css'
import './i18n/config'
import App from './App.tsx'
import { AuthProvider } from './contexts/AuthContext'
import { UISettingsProvider } from './contexts/UISettingsContext'
import { ServerProvider } from './contexts/ServerContext'

// Create premium Sovereign theme
const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#6a00ff',
      light: '#8a20ff',
      dark: '#4a00bf',
    },
    secondary: {
      main: '#00d2ff',
    },
    background: {
      default: '#0a0a0c',
      paper: 'rgba(25, 25, 30, 0.9)',
    },
    text: {
      primary: '#ffffff',
      secondary: '#a0a0ab',
    },
  },
  typography: {
    fontFamily: "'Outfit', 'Inter', -apple-system, sans-serif",
    h4: {
      fontWeight: 700,
      letterSpacing: '-0.5px',
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.5)',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(10, 10, 12, 0.8)',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundImage: 'none',
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: '#0a0a0c',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
        },
      },
    },
  },
});

// Create query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <SnackbarProvider maxSnack={3}>
          <AuthProvider>
            <UISettingsProvider>
              <ServerProvider>
                <BrowserRouter>
                  <App />
                </BrowserRouter>
              </ServerProvider>
            </UISettingsProvider>
          </AuthProvider>
        </SnackbarProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
)
