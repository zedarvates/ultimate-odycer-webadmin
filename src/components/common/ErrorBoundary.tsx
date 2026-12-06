import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Box, Typography, Button, Paper } from '@mui/material';
import { ErrorOutline as ErrorIcon, Refresh as RefreshIcon } from '@mui/icons-material';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          minHeight="400px"
          p={3}
        >
          <Paper 
            className="premium-card" 
            sx={{ 
              p: 4, 
              textAlign: 'center', 
              maxWidth: 500,
              border: '1px solid rgba(244, 67, 54, 0.3)'
            }}
          >
            <ErrorIcon color="error" sx={{ fontSize: 64, mb: 2 }} />
            <Typography variant="h5" gutterBottom className="gradient-text">
              Ce module n’a pas pu s’afficher
            </Typography>
            <Typography variant="body1" color="text.secondary" paragraph>
              Une erreur d’affichage est survenue. Vous pouvez réessayer ou ouvrir un autre module. Le serveur et ses données ne sont pas réinitialisés.
            </Typography>
            {this.state.error && (
              <Box 
                sx={{ 
                  bgcolor: 'rgba(0,0,0,0.3)', 
                  p: 2, 
                  borderRadius: 1, 
                  mb: 3, 
                  textAlign: 'left',
                  overflowX: 'auto'
                }}
              >
                <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#f44336' }}>
                  {this.state.error.toString()}
                </Typography>
              </Box>
            )}
            <Button
              variant="contained"
              startIcon={<RefreshIcon />}
              onClick={this.handleReset}
              className="shimmer-bg"
            >
              Réessayer l’affichage
            </Button>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
