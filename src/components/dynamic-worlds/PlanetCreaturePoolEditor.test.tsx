import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  planetFromBinding,
  updatePlanetCreaturePool,
} from '../../utils/planetBinding'
import { PlanetCreaturePoolEditor } from './PlanetCreaturePoolEditor'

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
  creature_pool: {
    include: ['celt_*'],
    exclude: ['celt_kelpie'],
  },
}

function Harness() {
  const [planet, setPlanet] = useState(() => planetFromBinding(binding))
  return (
    <PlanetCreaturePoolEditor
      pool={planet.creaturePool}
      onChange={update => setPlanet(current => updatePlanetCreaturePool(current, update))}
    />
  )
}

describe('PlanetCreaturePoolEditor', () => {
  it('adds a normalized wildcard to the include list', () => {
    render(<Harness />)

    fireEvent.change(screen.getByLabelText('Ajouter un motif inclus'), {
      target: { value: ' UNDEAD_* ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter inclusion' }))

    expect(screen.getByText('undead_*')).toBeInTheDocument()
    expect(screen.getByText('celt_*')).toBeInTheDocument()
  })

  it('removes an exclusion without changing inclusions', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer exclusion celt_kelpie' }))

    expect(screen.queryByText('celt_kelpie')).not.toBeInTheDocument()
    expect(screen.getByText('celt_*')).toBeInTheDocument()
  })
})
