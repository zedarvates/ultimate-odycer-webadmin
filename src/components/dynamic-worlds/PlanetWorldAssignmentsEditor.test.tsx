import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  planetFromBinding,
  updatePlanetWorldAssignments,
} from '../../utils/planetBinding'
import { PlanetWorldAssignmentsEditor } from './PlanetWorldAssignmentsEditor'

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
  dungeons: ['old_crypt'],
}

function Harness() {
  const [planet, setPlanet] = useState(() => planetFromBinding(binding))
  return (
    <PlanetWorldAssignmentsEditor
      cities={planet.cities}
      dungeons={planet.dungeons}
      onChange={update => setPlanet(current => updatePlanetWorldAssignments(current, update))}
    />
  )
}

describe('PlanetWorldAssignmentsEditor', () => {
  it('adds a normalized city assignment', () => {
    render(<Harness />)

    fireEvent.change(screen.getByLabelText('Ajouter une ville'), {
      target: { value: ' Moon Port ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter ville' }))

    expect(screen.getByText('moon_port')).toBeInTheDocument()
    expect(screen.getByText('havre_du_roi')).toBeInTheDocument()
  })

  it('removes a dungeon assignment without removing cities', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer donjon old_crypt' }))

    expect(screen.queryByText('old_crypt')).not.toBeInTheDocument()
    expect(screen.getByText('havre_du_roi')).toBeInTheDocument()
  })
})
