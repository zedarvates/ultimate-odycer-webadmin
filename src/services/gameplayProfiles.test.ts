import { describe, expect, it, vi } from 'vitest'
import apiService from './api'
import { gameplayProfiles } from './gameplayProfiles'

vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
describe('Gameplay agent API contract', () => {
  it('uses the same bounded endpoints and revision as WebAdmin', async () => {
    vi.mocked(apiService.post).mockResolvedValue({ data: { valid: true } })
    await gameplayProfiles.validate(9, { player_damage: 'disabled' })
    expect(apiService.post).toHaveBeenLastCalledWith('/admin/gameplay/validate', {
      expected_revision: 9, options: { player_damage: 'disabled' },
    })
    await gameplayProfiles.save(9, { player_damage: 'disabled' })
    expect(apiService.post).toHaveBeenLastCalledWith('/admin/gameplay/config', {
      expected_revision: 9, options: { player_damage: 'disabled' },
    })
  })
})
