export const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message) return error.message;
  if (!error || typeof error !== 'object') return fallback;

  const response = (error as { response?: unknown }).response;
  if (!response || typeof response !== 'object') return fallback;

  const data = (response as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return fallback;

  const message = (data as { message?: unknown }).message;
  return typeof message === 'string' && message.length > 0 ? message : fallback;
};
