import { describe, expect, it } from 'vitest'
import {
  gravityGToMs2,
  gravityMs2ToG,
  planetFromBinding,
  updatePlanetBiomes,
  updatePlanetCreaturePool,
  updatePlanetInputs,
  updatePlanetKillZone,
  updatePlanetWeatherProfile,
  updatePlanetWorldAssignments,
} from './planetBinding'

const terre = {
  planet_id: 'terre',
  primary: true,
  inputs: {
    seed: 1234,
    gravity_ms2: 9.80665,
    oxygen_fraction: 0.21,
    pressure_atm: 1,
    temperature_k: 288.15,
    star_luminosity: 1,
  },
  kill_zone: {
    enabled: true,
    deepest_point_y: 0,
    offset_meters: 800,
    radius_meters: 500,
    center_x: 0,
    center_z: 0,
    respawn_x: 0,
    respawn_y: 10,
    respawn_z: 0,
  },
  biomes: ['forest_biome'],
  creature_pool: { include: [], exclude: [] },
  cities: ['havre_du_roi'],
  dungeons: [],
  weather_profile: '',
}

describe('planetFromBinding', () => {
  it('maps an authoritative planet binding without inventing another planet', () => {
    const planet = planetFromBinding(terre)
    expect(planet.id).toBe('terre')
    expect(planet.name).toBe('terre')
    expect(planet.gravity).toBeCloseTo(1, 5)
    expect(planet.status).toBe('published')
    expect(planet.kill_zone.radius_meters).toBe(500)
  })
})

describe('updatePlanetKillZone', () => {
  it('preserves every non-kill-zone field in the canonical descriptor', () => {
    const planet = updatePlanetKillZone(planetFromBinding(terre), { radius_meters: 900 })
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.kill_zone.radius_meters).toBe(900)
    expect(descriptor.inputs).toEqual(terre.inputs)
    expect(descriptor.biomes).toEqual(['forest_biome'])
    expect(descriptor.cities).toEqual(['havre_du_roi'])
    expect(descriptor.creature_pool).toEqual(terre.creature_pool)
  })
})

describe('updatePlanetBiomes', () => {
  it('normalizes unique biome ids while preserving the rest of the descriptor', () => {
    const planet = updatePlanetBiomes(planetFromBinding(terre), [
      ' Forest Biome ',
      'forest_biome',
      'OCEAN-BIOME',
      '',
    ])
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.biomes).toEqual(['forest_biome', 'ocean-biome'])
    expect(descriptor.biomes).toEqual(['forest_biome', 'ocean-biome'])
    expect(descriptor.inputs).toEqual(terre.inputs)
    expect(descriptor.kill_zone).toEqual(terre.kill_zone)
    expect(descriptor.cities).toEqual(terre.cities)
    expect(descriptor.creature_pool).toEqual(terre.creature_pool)
  })
})

describe('updatePlanetWorldAssignments', () => {
  it('updates normalized city and dungeon ids without changing other planet data', () => {
    const planet = updatePlanetWorldAssignments(planetFromBinding(terre), {
      cities: [' Havre Du Roi ', 'havre_du_roi', 'Moon-Port'],
      dungeons: [' Crystal Cave ', 'crystal_cave'],
    })
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.cities).toEqual(['havre_du_roi', 'moon-port'])
    expect(planet.dungeons).toEqual(['crystal_cave'])
    expect(descriptor.cities).toEqual(['havre_du_roi', 'moon-port'])
    expect(descriptor.dungeons).toEqual(['crystal_cave'])
    expect(descriptor.inputs).toEqual(terre.inputs)
    expect(descriptor.kill_zone).toEqual(terre.kill_zone)
    expect(descriptor.biomes).toEqual(terre.biomes)
    expect(descriptor.creature_pool).toEqual(terre.creature_pool)
  })
})

describe('updatePlanetCreaturePool', () => {
  it('normalizes server-compatible pool patterns while preserving other planet data', () => {
    const planet = updatePlanetCreaturePool(planetFromBinding(terre), {
      include: [' CELT_* ', 'celt_*', 'cn_nian', 'bad*pattern'],
      exclude: ['celt_kelpie', '*'],
    })
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.creaturePool).toEqual({
      include: ['celt_*', 'cn_nian'],
      exclude: ['celt_kelpie', '*'],
    })
    expect(descriptor.creature_pool).toEqual(planet.creaturePool)
    expect(descriptor.inputs).toEqual(terre.inputs)
    expect(descriptor.kill_zone).toEqual(terre.kill_zone)
    expect(descriptor.biomes).toEqual(terre.biomes)
    expect(descriptor.cities).toEqual(terre.cities)
    expect(descriptor.dungeons).toEqual(terre.dungeons)
  })
})

describe('updatePlanetWeatherProfile', () => {
  it('stores a known server weather type without changing other planet data', () => {
    const planet = updatePlanetWeatherProfile(planetFromBinding(terre), 'blood_moon')
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.weatherProfile).toBe('blood_moon')
    expect(descriptor.weather_profile).toBe('blood_moon')
    expect(descriptor.inputs).toEqual(terre.inputs)
    expect(descriptor.kill_zone).toEqual(terre.kill_zone)
    expect(descriptor.biomes).toEqual(terre.biomes)
    expect(descriptor.cities).toEqual(terre.cities)
    expect(descriptor.dungeons).toEqual(terre.dungeons)
    expect(descriptor.creature_pool).toEqual(terre.creature_pool)
  })
})

describe('planetary physics', () => {
  it('converts gravity between G and meters per second squared', () => {
    expect(gravityMs2ToG(9.80665)).toBeCloseTo(1, 8)
    expect(gravityGToMs2(0.5)).toBeCloseTo(4.903325, 8)
  })

  it('updates inputs while preserving every other descriptor section', () => {
    const planet = updatePlanetInputs(planetFromBinding(terre), {
      oxygen_fraction: 0.33,
      temperature_k: 320,
    })
    const descriptor = JSON.parse(planet.descriptor)

    expect(planet.status).toBe('draft')
    expect(planet.inputs.oxygen_fraction).toBe(0.33)
    expect(planet.inputs.temperature_k).toBe(320)
    expect(descriptor.inputs.seed).toBe(1234)
    expect(descriptor.kill_zone).toEqual(terre.kill_zone)
    expect(descriptor.biomes).toEqual(terre.biomes)
    expect(descriptor.cities).toEqual(terre.cities)
  })

  it('clamps values to the server validator bounds', () => {
    const planet = updatePlanetInputs(planetFromBinding(terre), {
      gravity_ms2: 0,
      oxygen_fraction: 2,
      pressure_atm: -1,
      temperature_k: 20_000,
      star_luminosity: 2_000_000,
    })

    expect(planet.inputs.gravity_ms2).toBeGreaterThan(0)
    expect(planet.inputs.oxygen_fraction).toBe(1)
    expect(planet.inputs.pressure_atm).toBe(0)
    expect(planet.inputs.temperature_k).toBe(10_000)
    expect(planet.inputs.star_luminosity).toBe(1_000_000)
  })
})
