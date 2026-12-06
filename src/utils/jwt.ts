/**
 * JWT utilities for the WebAdmin
 */

export interface JWTPayload {
  sub: string | number;
  username: string;
  role: string;
  exp: number;
  [key: string]: unknown;
}

/**
 * Decodes a JWT token without verifying the signature (client-side only).
 */
export const decodeJWT = (token: string): JWTPayload | null => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      window.atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );

    const parsed: unknown = JSON.parse(jsonPayload);
    if (!parsed || typeof parsed !== 'object') return null;

    const payload = parsed as Record<string, unknown>;
    if (
      (typeof payload.sub !== 'string' && typeof payload.sub !== 'number') ||
      typeof payload.username !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    return payload as JWTPayload;
  } catch (error) {
    console.error('Failed to decode JWT:', error);
    return null;
  }
};

/**
 * Checks if a token is expired.
 */
export const isTokenExpired = (token: string): boolean => {
  const payload = decodeJWT(token);
  if (!payload || !payload.exp) return true;
  
  const currentTime = Math.floor(Date.now() / 1000);
  return payload.exp <= currentTime;
};
