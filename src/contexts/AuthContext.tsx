import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../types/api';
import { USER_ROLES } from '../types/api';
import type { UserRole } from '../types/api';
import { apiService } from '../services/api';
import { decodeJWT, isTokenExpired } from '../utils/jwt';
import { readWebAdminRateLimit, saveWebAdminRateLimit, webAdminRetryDeadline } from '../utils/webAdminRateLimit';
import { webAdminSessionScope } from '../utils/webAdminSessionScope';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRateLimited: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  hasPermission: (requiredRole: UserRole) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

const isUserRole = (role: string): role is UserRole =>
  Object.values(USER_ROLES).includes(role as UserRole);

const isUser = (value: unknown): value is User => {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'number' &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    typeof candidate.username === 'string' &&
    candidate.username.trim().length > 0 &&
    typeof candidate.role === 'string' &&
    isUserRole(candidate.role)
  );
};

const readUserFromToken = (token: string): User | null => {
  if (isTokenExpired(token)) return null;

  const decoded = decodeJWT(token);
  if (!decoded || !isUserRole(decoded.role) || decoded.username.trim().length === 0) return null;

  const id = Number(decoded.sub);
  if (!Number.isInteger(id) || id <= 0) return null;

  return {
    id,
    username: decoded.username,
    role: decoded.role,
  };
};

const resolveAuthenticatedUser = (
  response: { token: string; user?: User; mfa_required?: boolean },
  requireServerUser: boolean,
): User => {
  if (response.mfa_required || typeof response.token !== 'string' || response.token.length === 0) {
    throw new Error('Server returned an incomplete authentication response');
  }

  const tokenUser = readUserFromToken(response.token);
  if (!tokenUser) {
    throw new Error('Server returned an invalid or expired authentication token');
  }

  if (response.user === undefined) {
    if (requireServerUser) {
      throw new Error('Server returned no authentication identity');
    }
    return tokenUser;
  }

  if (!isUser(response.user)) {
    throw new Error('Server returned an invalid authentication identity');
  }

  if (
    response.user.id !== tokenUser.id ||
    response.user.username !== tokenUser.username ||
    response.user.role !== tokenUser.role
  ) {
    throw new Error('Authentication identity does not match token claims');
  }

  return tokenUser;
};

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [isRateLimited, setIsRateLimited] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    function finish() {
      setIsRateLimited(false);
      setIsLoading(false);
    }

    function waitForQuota(until: number) {
      const token = apiService.getAuthToken();
      const scope = webAdminSessionScope();
      clearTimeout(retryTimer);
      setUser(null);
      setIsRateLimited(true);
      setIsLoading(true);
      retryTimer = setTimeout(() => {
        if (apiService.getAuthToken() === token && webAdminSessionScope() === scope) {
          void verifySession();
        }
      }, Math.min(until - Date.now(), 2_147_483_647));
    }

    async function verifySession() {
      const token = apiService.getAuthToken();
      if (!token || !readUserFromToken(token)) {
        apiService.clearAuthToken();
        setUser(null);
        finish();
        return;
      }

      const scope = webAdminSessionScope();
      const savedDeadline = readWebAdminRateLimit(scope);
      if (savedDeadline !== null && savedDeadline > Date.now()) {
        waitForQuota(savedDeadline);
        return;
      }

      try {
        // Only a successful renewal from the server opens the protected views.
        const response = await apiService.refreshToken();
        const currentToken = apiService.getAuthToken();
        if (cancelled || webAdminSessionScope() !== scope ||
          (currentToken !== token && currentToken !== response.token)) return;
        const verifiedUser = resolveAuthenticatedUser(response, false);
        apiService.setAuthToken(response.token, response.refresh_token);
        saveWebAdminRateLimit(scope, null);
        setUser(verifiedUser);
      } catch (error) {
        if (cancelled || apiService.getAuthToken() !== token || webAdminSessionScope() !== scope) return;
        const retryDeadline = webAdminRetryDeadline(error);
        if (retryDeadline !== undefined) {
          const saved = readWebAdminRateLimit(scope);
          const until = saved !== null && saved > Date.now() ? saved : retryDeadline;
          saveWebAdminRateLimit(scope, until);
          waitForQuota(until);
          return;
        }
        apiService.clearAuthToken();
        setUser(null);
      }
      finish();
    }

    const unsubscribe = apiService.onRefreshRateLimit(waitForQuota);
    // Deferring the first call also avoids a duplicate request when React
    // runs effect setup and cleanup consecutively.
    retryTimer = setTimeout(verifySession, 0);
    return () => {
      cancelled = true;
      unsubscribe();
      clearTimeout(retryTimer);
    };
  }, []);

  const login = async (username: string, password: string): Promise<void> => {
    try {
      const response = await apiService.login({ username, password });
      const loggedInUser = resolveAuthenticatedUser(response, true);
      apiService.setAuthToken(response.token, response.refresh_token);
      setUser(loggedInUser);
      setIsRateLimited(false);
      setIsLoading(false);
    } catch {
      apiService.clearAuthToken();
      setUser(null);
      throw new Error('Login failed');
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await apiService.logout();
    } catch {
      // Even if logout fails, clear local state
    } finally {
      apiService.clearAuthToken();
      setUser(null);
      setIsRateLimited(false);
      setIsLoading(false);
    }
  };

  const refreshToken = async (): Promise<void> => {
    const token = apiService.getAuthToken();
    const scope = webAdminSessionScope();
    try {
      const response = await apiService.refreshToken();
      const currentToken = apiService.getAuthToken();
      if (webAdminSessionScope() !== scope || (currentToken !== token && currentToken !== response.token)) return;
      const refreshedUser = resolveAuthenticatedUser(response, false);
      apiService.setAuthToken(response.token, response.refresh_token);
      setUser(refreshedUser);
    } catch (error) {
      if (webAdminRetryDeadline(error) !== undefined) throw error;
      if (apiService.getAuthToken() === token && webAdminSessionScope() === scope) {
        apiService.clearAuthToken();
        setUser(null);
      }
      throw new Error('Session expired');
    }
  };

  const hasPermission = (requiredRole: UserRole): boolean => {
    if (!user) return false;

    const roleHierarchy: Record<UserRole, number> = {
      [USER_ROLES.VIEWER]: 1,
      [USER_ROLES.MODERATOR]: 2,
      [USER_ROLES.ADMIN]: 3,
      [USER_ROLES.SUPER_ADMIN]: 4
    };

    const currentRank = roleHierarchy[user.role];
    const requiredRank = roleHierarchy[requiredRole];
    return currentRank !== undefined && requiredRank !== undefined && currentRank >= requiredRank;
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    isRateLimited,
    login,
    logout,
    refreshToken,
    hasPermission
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

const defaultAuthContext: AuthContextType = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isRateLimited: false,
  login: async () => {
    throw new Error('AuthProvider is not available');
  },
  logout: async () => {
    apiService.clearAuthToken();
  },
  refreshToken: async () => {
    throw new Error('AuthProvider is not available');
  },
  hasPermission: () => false,
};

// eslint-disable-next-line react-refresh/only-export-components -- Provider and its context hook form one public module.
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    console.warn('useAuth hook called outside AuthProvider. Authentication is unavailable.');
    return defaultAuthContext;
  }
  return context;
};
