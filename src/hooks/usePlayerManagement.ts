import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiService } from '../services/api';
import type { Player, PlayerStats, ActionResponse } from '../types/api';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../utils/errors';

export const usePlayerStats = (playerId: number) =>
  useQuery<PlayerStats>({
    queryKey: ['playerStats', playerId],
    queryFn: () => apiService.getPlayerStats(playerId),
    enabled: playerId > 0,
  });

export const usePlayerManagement = () => {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();

  const { data, isLoading, error, refetch } = useQuery<{ players: Player[]; total: number }>({
    queryKey: ['players'],
    queryFn: () => apiService.getPlayers(),
    refetchInterval: 10000,
  });

  const players = data?.players || [];
  const totalPlayers = data?.total || 0;

  const banPlayerMutation = useMutation({
    mutationFn: ({ playerId, reason, duration }: { playerId: number; reason: string; duration?: number }) =>
      apiService.banPlayer(playerId, reason, duration),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Player banned successfully', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to ban player'), { variant: 'error' });
    },
  });

  const unbanPlayerMutation = useMutation({
    mutationFn: (playerId: number) => apiService.unbanPlayer(playerId),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Player unbanned successfully', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to unban player'), { variant: 'error' });
    },
  });

  const mutePlayerMutation = useMutation({
    mutationFn: ({ playerId, reason, duration }: { playerId: number; reason: string; duration?: number }) =>
      apiService.mutePlayer(playerId, reason, duration),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Player muted successfully', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to mute player'), { variant: 'error' });
    },
  });

  const unmutePlayerMutation = useMutation({
    mutationFn: (playerId: number) => apiService.unmutePlayer(playerId),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Player unmuted successfully', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to unmute player'), { variant: 'error' });
    },
  });

  const kickPlayerMutation = useMutation({
    mutationFn: ({ playerId, reason }: { playerId: number; reason: string }) =>
      apiService.kickPlayer(playerId, reason),
    onSuccess: (data: ActionResponse) => {
      enqueueSnackbar(data.message || 'Player kicked successfully', { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Failed to kick player'), { variant: 'error' });
    },
  });

  return {
    players,
    totalPlayers,
    isLoading,
    error,
    refetch,
    banPlayer: banPlayerMutation.mutate,
    unbanPlayer: unbanPlayerMutation.mutate,
    mutePlayer: mutePlayerMutation.mutate,
    unmutePlayer: unmutePlayerMutation.mutate,
    kickPlayer: kickPlayerMutation.mutate,
    isBanning: banPlayerMutation.isPending,
    isUnbanning: unbanPlayerMutation.isPending,
    isMuting: mutePlayerMutation.isPending,
    isUnmuting: unmutePlayerMutation.isPending,
    isKicking: kickPlayerMutation.isPending,
  };
};
