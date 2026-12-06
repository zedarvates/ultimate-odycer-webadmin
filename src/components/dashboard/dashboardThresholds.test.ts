import { afterEach, describe, expect, it } from 'vitest'
import { defaultThresholds, readThresholds, thresholdStorageKey } from './dashboardThresholds'

afterEach(() => localStorage.clear())

describe('dashboard alert thresholds', () => {
  it('restores valid thresholds for the same account only', () => {
    const key = thresholdStorageKey(12)
    localStorage.setItem(key, JSON.stringify({ cpu: 75, memory: 42 }))
    expect(readThresholds(key)).toEqual({ cpu: 75, memory: 42 })
    expect(readThresholds(thresholdStorageKey(13))).toEqual(defaultThresholds)
  })

  it('keeps defaults for malformed, out-of-range and non-integer values', () => {
    const key = thresholdStorageKey(12)
    localStorage.setItem(key, '{')
    expect(readThresholds(key)).toEqual(defaultThresholds)
    localStorage.setItem(key, JSON.stringify({ cpu: 18.5, memory: 100 }))
    expect(readThresholds(key)).toEqual(defaultThresholds)
    localStorage.setItem(key, JSON.stringify({ cpu: '2', memory: 1 }))
    expect(readThresholds(key)).toEqual({ cpu: 85, memory: 1 })
  })
})
