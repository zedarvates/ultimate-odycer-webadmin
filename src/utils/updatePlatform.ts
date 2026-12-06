export type UpdatePlatform = 'windows-x86_64' | 'linux-x86_64'

export interface UpdatePlatformChoice {
  value?: UpdatePlatform
  source: 'server' | 'deployment' | 'operator' | 'unknown' | 'unsupported'
}

export const UPDATE_PLATFORM_LABELS: Record<UpdatePlatform, string> = {
  'windows-x86_64': 'Windows x86-64',
  'linux-x86_64': 'Linux x86-64',
}

const supported = (value: unknown): value is UpdatePlatform =>
  value === 'windows-x86_64' || value === 'linux-x86_64'

/** Browser OS is intentionally absent from this server-target contract. */
export function resolveUpdatePlatform(
  reported: unknown,
  configured: unknown,
  selected: unknown,
): UpdatePlatformChoice {
  if (reported !== undefined && reported !== null && reported !== '') {
    return supported(reported) ? { value: reported, source: 'server' } : { source: 'unsupported' }
  }
  if (configured !== undefined && configured !== null && configured !== '') {
    return supported(configured) ? { value: configured, source: 'deployment' } : { source: 'unsupported' }
  }
  if (supported(selected)) return { value: selected, source: 'operator' }
  return { source: 'unknown' }
}
