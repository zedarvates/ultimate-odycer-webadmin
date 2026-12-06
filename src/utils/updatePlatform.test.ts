import { describe, expect, it } from 'vitest'
import { resolveUpdatePlatform } from './updatePlatform'

describe('server update platform authority', () => {
  it.each(['windows-x86_64', 'linux-x86_64'])('uses the reported server target %s', platform => {
    expect(resolveUpdatePlatform(platform, undefined, undefined)).toEqual({ value: platform, source: 'server' })
  })
  it('keeps a verified server response ahead of stale deployment/operator choices', () => {
    expect(resolveUpdatePlatform('linux-x86_64', 'windows-x86_64', 'windows-x86_64'))
      .toEqual({ value: 'linux-x86_64', source: 'server' })
  })
  it('supports an explicit legacy-server deployment setting', () => {
    expect(resolveUpdatePlatform(undefined, 'linux-x86_64', undefined))
      .toEqual({ value: 'linux-x86_64', source: 'deployment' })
  })
  it('requires an explicit choice when the server and deployment are silent', () => {
    expect(resolveUpdatePlatform(undefined, '', '')).toEqual({ source: 'unknown' })
    expect(resolveUpdatePlatform(undefined, '', 'windows-x86_64'))
      .toEqual({ value: 'windows-x86_64', source: 'operator' })
  })
  it.each(['linux-aarch64', 'Win32', 42])('does not reinterpret an unsupported reported target %s', platform => {
    expect(resolveUpdatePlatform(platform, 'linux-x86_64', 'linux-x86_64')).toEqual({ source: 'unsupported' })
  })
  it('does not silently override invalid deployment configuration', () => {
    expect(resolveUpdatePlatform(undefined, 'Windows', 'linux-x86_64')).toEqual({ source: 'unsupported' })
  })
})
