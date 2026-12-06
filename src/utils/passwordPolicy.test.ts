import { describe, expect, it } from 'vitest';
import {
  MAX_ADMIN_PASSWORD_LENGTH,
  getTemporaryAdminPasswordError,
} from './passwordPolicy';

describe('temporary admin password policy', () => {
  it('rejects empty and short passwords', () => {
    expect(getTemporaryAdminPasswordError('')).toMatch(/obligatoire/i);
    expect(getTemporaryAdminPasswordError('short')).toMatch(/12/);
  });

  it('rejects known bootstrap credentials case-insensitively', () => {
    expect(getTemporaryAdminPasswordError('ChangeMe2026!')).not.toBeNull();
    expect(getTemporaryAdminPasswordError('CHANGEME2026!')).not.toBeNull();
  });

  it('rejects oversized passwords', () => {
    expect(getTemporaryAdminPasswordError('x'.repeat(MAX_ADMIN_PASSWORD_LENGTH + 1))).not.toBeNull();
  });

  it('accepts a non-default passphrase within bounds', () => {
    expect(getTemporaryAdminPasswordError('correct-horse-battery-staple')).toBeNull();
  });
});
