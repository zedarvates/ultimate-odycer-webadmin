import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  planetFromBinding,
  updatePlanetWeatherProfile,
} from '../../utils/planetBinding'
import { PlanetWeatherProfileEditor } from './PlanetWeatherProfileEditor'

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
  weather_profile: '',
}

function Harness() {
  const [planet, setPlanet] = useState(() => planetFromBinding(binding))
  return (
    <PlanetWeatherProfileEditor
      value={planet.weatherProfile}
      onChange={profile => setPlanet(current => updatePlanetWeatherProfile(current, profile))}
    />
  )
}

describe('PlanetWeatherProfileEditor', () => {
  it('selects a server-supported initial weather profile', () => {
    render(<Harness />)
    const field = screen.getByLabelText('Profil météo initial')

    fireEvent.change(field, { target: { value: 'blood_moon' } })

    expect(field).toHaveValue('blood_moon')
  })
})
