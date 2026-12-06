export const MIN_ADMIN_PASSWORD_LENGTH = 12;
export const MAX_ADMIN_PASSWORD_LENGTH = 128;

const BLOCKED_ADMIN_PASSWORDS = new Set([
  'changeme2026!',
  'change_me_immediately',
  'password1234',
  'adminadmin12',
]);

export function getTemporaryAdminPasswordError(password: string): string | null {
  if (!password) return 'Le mot de passe temporaire est obligatoire.';
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return `Le mot de passe doit contenir au moins ${MIN_ADMIN_PASSWORD_LENGTH} caractères.`;
  }
  if (password.length > MAX_ADMIN_PASSWORD_LENGTH) {
    return `Le mot de passe ne peut pas dépasser ${MAX_ADMIN_PASSWORD_LENGTH} caractères.`;
  }
  if (BLOCKED_ADMIN_PASSWORDS.has(password.toLowerCase())) {
    return 'Ce mot de passe temporaire est connu et interdit.';
  }
  return null;
}
