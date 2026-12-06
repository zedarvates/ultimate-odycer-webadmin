import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { planetFromBinding, updatePlanetBiomes } from '../../utils/planetBinding'
import { PlanetBiomeEditor } from './PlanetBiomeEditor'

const binding = {
  planet_id: 'terre',
  inputs: {
    seed: 1234,
    gravity_ms2: 9.80665,
    oxygen_fraction: 0.21,
    pressure_atm: 1,
    temperature_k: 288.15,
    star_luminosity: 1,
  },
  kill_zone: { enabled: false },
  biomes: ['forest_biome'],
  cities: ['havre_du_roi'],
}

function Harness() {
  const [planet, setPlanet] = useState(() => planetFromBinding(binding))
  return (
    <PlanetBiomeEditor
      biomes={planet.biomes}
      onChange={biomes => setPlanet(current => updatePlanetBiomes(current, biomes))}
    />
  )
}

describe('PlanetBiomeEditor', () => {
  it('adds a normalized biome without duplicating an existing id', () => {
    render(<Harness />)

    fireEvent.change(screen.getByLabelText('Ajouter un biome'), {
      target: { value: ' Forest Biome ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(screen.getAllByText('forest_biome')).toHaveLength(1)

    fireEvent.change(screen.getByLabelText('Ajouter un biome'), {
      target: { value: 'Ocean Biome' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(screen.getByText('ocean_biome')).toBeInTheDocument()
  })

  it('removes a biome from the authoritative list', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer forest_biome' }))
    expect(screen.queryByText('forest_biome')).not.toBeInTheDocument()
  })
})
