import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlanetPhysicsFields } from './PlanetPhysicsFields'

const inputs = {
  seed: 777,
  gravity_ms2: 9.80665,
  oxygen_fraction: 0.2,
  pressure_atm: 1.25,
  temperature_k: 280,
  star_luminosity: 0.9,
}

describe('PlanetPhysicsFields', () => {
  it('commits a decimal gravity value only when the field loses focus', () => {
    const onChange = vi.fn()
    render(<PlanetPhysicsFields planetId="test" inputs={inputs} onChange={onChange} />)
    const field = screen.getByRole('spinbutton', { name: 'Gravité (G)' })

    fireEvent.change(field, { target: { value: '' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: '0.5' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.blur(field)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].gravity_ms2).toBeCloseTo(4.903325, 6)
  })
})
