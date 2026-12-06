import { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiService } from '../services/api';
import type { ServerStatus, ActionResponse } from '../types/api';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../utils/errors';

export const useServerManagement = () => {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();

  const { data: serverStatus, isLoading: statusLoading, error, refetch } = useQuery<ServerStatus>({
    queryKey: ['serverStatus'],
    queryFn: () => apiService.getServerStatus(),
    refetchInterval: (query) => {
      if (query.state.status === 'error') {
        const failureCount = query.state.errorUpdateCount;
        // Progressive delay: 5s, 10s, 20s, up to 60s max
        return Math.min(5000 * Math.pow(2, failureCount), 60000);
      }
      return 5000;
    },
  });

  const restartMutation = useMutation({
    mutationFn: () => apiService.restartServer(),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Server restart initiated', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['serverStatus'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to restart server'), { variant: 'error' });
    },
  });

  const shutdownMutation = useMutation({
    mutationFn: () => apiService.shutdownServer(),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Server shutdown initiated', { variant: 'warning' });
      queryClient.invalidateQueries({ queryKey: ['serverStatus'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to shutdown server'), { variant: 'error' });
    },
  });

  const reloadConfigMutation = useMutation({
    mutationFn: () => apiService.reloadConfig(),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Configuration reloaded', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['serverStatus'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to reload configuration'), { variant: 'error' });
    },
  });

  const restartServer = useCallback(() => {
    restartMutation.mutate();
  }, [restartMutation]);

  const shutdownServer = useCallback(() => {
    shutdownMutation.mutate();
  }, [shutdownMutation]);

  const reloadConfig = useCallback(() => {
    reloadConfigMutation.mutate();
  }, [reloadConfigMutation]);

  return {
    serverStatus,
    isLoading: statusLoading,
    error,
    refetch,
    restartServer,
    shutdownServer,
    reloadConfig,
    isRestarting: restartMutation.isPending,
    isShuttingDown: shutdownMutation.isPending,
    isReloadingConfig: reloadConfigMutation.isPending,
  };
};
