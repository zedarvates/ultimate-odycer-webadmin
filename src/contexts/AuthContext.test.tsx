import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const mockApiService = vi.hoisted(() => ({
  login: vi.fn(),
  logout: vi.fn(),
  refreshToken: vi.fn(),
  setAuthToken: vi.fn(),
  clearAuthToken: vi.fn(),
  getAuthToken: vi.fn(),
  onRefreshRateLimit: vi.fn(),
}));

vi.mock('../services/api', () => ({ apiService: mockApiService }));

const makeToken = (claims: {
  sub: number;
  username: string;
  role: string;
  exp: number;
}) => {
  const encode = (value: unknown) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(claims)}.test-signature`;
};

const AuthProbe: React.FC = () => {
  const auth = useAuth();
  const [loginResult, setLoginResult] = React.useState('idle');

  const attemptLogin = () => {
    void auth.login('operator', 'secret')
      .then(() => setLoginResult('success'))
      .catch(() => setLoginResult('failed'));
  };

  return (
    <div>
      <span data-testid="status">
        {auth.isLoading ? 'loading' : auth.isAuthenticated ? 'authenticated' : 'guest'}
      </span>
      <span data-testid="rate-limited">{String(auth.isRateLimited)}</span>
      <span data-testid="username">{auth.user?.username ?? 'none'}</span>
      <span data-testid="admin-permission">{auth.hasPermission('admin') ? 'allowed' : 'denied'}</span>
      <span data-testid="login-result">{loginResult}</span>
      <button type="button" onClick={attemptLogin}>login</button>
    </div>
  );
};

const renderProvider = () => render(<AuthProvider><AuthProbe /></AuthProvider>);

describe('AuthContext fail-closed authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();

    mockApiService.onRefreshRateLimit.mockReturnValue(() => {});
    mockApiService.getAuthToken.mockImplementation(() => sessionStorage.getItem('auth_token'));
    mockApiService.setAuthToken.mockImplementation((token: string, refreshToken?: string) => {
      sessionStorage.setItem('auth_token', token);
      if (refreshToken) sessionStorage.setItem('refresh_token', refreshToken);
    });
    mockApiService.clearAuthToken.mockImplementation(() => {
      sessionStorage.removeItem('auth_token');
      sessionStorage.removeItem('refresh_token');
    });
    mockApiService.logout.mockResolvedValue({ success: true, message: 'logged out' });
  });

  it('grants no identity or permission when useAuth is called outside AuthProvider', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<AuthProbe />);

    expect(screen.getByTestId('status')).toHaveTextContent('guest');
    expect(screen.getByTestId('username')).toHaveTextContent('none');
    expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
  });

  it('keeps the user logged out when the authentication server is unavailable', async () => {
    mockApiService.login.mockRejectedValue(new Error('Network Error'));
    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('guest'));

    screen.getByRole('button', { name: 'login' }).click();
    await waitFor(() => expect(screen.getByTestId('login-result')).toHaveTextContent('failed'));

    expect(screen.getByTestId('status')).toHaveTextContent('guest');
    expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
    expect(sessionStorage.getItem('auth_token')).toBeNull();
  });

  it('rejects an expired token returned by login', async () => {
    const expiredToken = makeToken({
      sub: 42,
      username: 'operator',
      role: 'admin',
      exp: Math.floor(Date.now() / 1000) - 1,
    });
    mockApiService.login.mockResolvedValue({
      token: expiredToken,
      user: { id: 42, username: 'operator', role: 'admin' },
    });
    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('guest'));

    screen.getByRole('button', { name: 'login' }).click();
    await waitFor(() => expect(screen.getByTestId('login-result')).toHaveTextContent('failed'));

    expect(screen.getByTestId('status')).toHaveTextContent('guest');
    expect(sessionStorage.getItem('auth_token')).toBeNull();
  });

  it('rejects a server identity that does not match the token claims', async () => {
    const token = makeToken({
      sub: 42,
      username: 'operator',
      role: 'viewer',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    mockApiService.login.mockResolvedValue({
      token,
      user: { id: 42, username: 'operator', role: 'admin' },
    });
    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('guest'));

    screen.getByRole('button', { name: 'login' }).click();
    await waitFor(() => expect(screen.getByTestId('login-result')).toHaveTextContent('failed'));

    expect(screen.getByTestId('status')).toHaveTextContent('guest');
    expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
    expect(sessionStorage.getItem('auth_token')).toBeNull();
  });

  it('restores a session only after the server renews the stored bearer token', async () => {
    const storedToken = makeToken({
      sub: 7,
      username: 'moderator',
      role: 'moderator',
      exp: Math.floor(Date.now() / 1000) + 1800,
    });
    const renewedToken = makeToken({
      sub: 7,
      username: 'moderator',
      role: 'moderator',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    sessionStorage.setItem('auth_token', storedToken);
    mockApiService.refreshToken.mockResolvedValue({ token: renewedToken });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(mockApiService.refreshToken).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('username')).toHaveTextContent('moderator');
    expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
    expect(sessionStorage.getItem('auth_token')).toBe(renewedToken);
  });

  it('keeps the session closed through a rate limit and verifies it after a reload', async () => {
    vi.useFakeTimers();
    try {
      const storedToken = makeToken({
        sub: 7,
        username: 'operator',
        role: 'admin',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      const renewedToken = makeToken({
        sub: 7,
        username: 'operator',
        role: 'admin',
        exp: Math.floor(Date.now() / 1000) + 7200,
      });
      sessionStorage.setItem('auth_token', storedToken);
      mockApiService.refreshToken
        .mockRejectedValueOnce({ isAxiosError: true, response: { status: 429, headers: { 'retry-after': '2' } } })
        .mockResolvedValueOnce({ token: renewedToken });

      const first = renderProvider();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByTestId('rate-limited')).toHaveTextContent('true');
      expect(screen.getByTestId('status')).toHaveTextContent('loading');
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
      expect(sessionStorage.getItem('auth_token')).toBe(storedToken);

      first.unmount();
      renderProvider();
      await act(() => vi.advanceTimersByTimeAsync(1_999));
      expect(mockApiService.refreshToken).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('rate-limited')).toHaveTextContent('true');
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');

      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(mockApiService.refreshToken).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('rate-limited')).toHaveTextContent('false');
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('allowed');
      expect(sessionStorage.getItem('auth_token')).toBe(renewedToken);
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes an open session on throttled renewal and reopens it after server verification', async () => {
    vi.useFakeTimers();
    try {
      const token = makeToken({ sub: 7, username: 'operator', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 });
      const renewed = makeToken({ sub: 7, username: 'operator', role: 'admin', exp: Math.floor(Date.now() / 1000) + 7200 });
      sessionStorage.setItem('auth_token', token);
      mockApiService.refreshToken.mockResolvedValueOnce({ token }).mockResolvedValueOnce({ token: renewed });

      renderProvider();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('allowed');

      const listener = mockApiService.onRefreshRateLimit.mock.calls[0][0] as (until: number) => void;
      act(() => listener(Date.now() + 2000));
      expect(screen.getByTestId('status')).toHaveTextContent('loading');
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
      expect(sessionStorage.getItem('auth_token')).toBe(token);

      await act(() => vi.advanceTimersByTimeAsync(1999));
      expect(mockApiService.refreshToken).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(mockApiService.refreshToken).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
      expect(screen.getByTestId('admin-permission')).toHaveTextContent('allowed');
      expect(sessionStorage.getItem('auth_token')).toBe(renewed);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears a stored session when server-side renewal is refused', async () => {
    const storedToken = makeToken({
      sub: 7,
      username: 'moderator',
      role: 'moderator',
      exp: Math.floor(Date.now() / 1000) + 1800,
    });
    sessionStorage.setItem('auth_token', storedToken);
    mockApiService.refreshToken.mockRejectedValue(new Error('Unauthorized'));

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('guest'));
    expect(screen.getByTestId('admin-permission')).toHaveTextContent('denied');
    expect(sessionStorage.getItem('auth_token')).toBeNull();
  });
});
