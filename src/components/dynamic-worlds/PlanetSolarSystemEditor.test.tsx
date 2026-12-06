import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { OrbitMembershipResponse } from '../../types/cosmicOrbits'
import type { OrbitFormInput } from '../../utils/cosmicOrbitMembership'
import { ORBIT_REASSIGN_CONFLICT_MESSAGE } from '../../utils/cosmicOrbitMembership'
import { PlanetSolarSystemEditor } from './PlanetSolarSystemEditor'

const memberships: OrbitMembershipResponse = {
  schema: 'ultimate-odycer.cosmic-orbit-memberships.v1',
  systems: [
    {
      id: 'sol',
      name: 'Sol',
      sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      orbits: [{ body_id: 'terra', distance_au: 1, period_days: 365.25 }],
    },
    {
      id: 'kepler',
      name: 'Kepler',
      sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      orbits: [],
    },
  ],
  memberships: [
    {
      body_type: 'planet',
      body_id: 'terra',
      system_id: 'sol',
      distance_au: 1,
      period_days: 365.25,
    },
  ],
  conflicts: [{ kind: 'multiple_membership', body_id: 'eris' }],
  unassigned: [{ body_type: 'planet', body_id: 'mars' }],
}

interface HarnessProps {
  planetId?: string
  loading?: boolean
  conflict409?: boolean
}

function Harness({ planetId = 'terra', loading = false, conflict409 = false }: HarnessProps) {
  const [latest, setLatest] = useState(memberships)
  const [submitted, setSubmitted] = useState<OrbitFormInput | null>(null)
  const [reloads, setReloads] = useState(0)

  const reassign = async (input: OrbitFormInput) => {
    if (conflict409) throw new Error(ORBIT_REASSIGN_CONFLICT_MESSAGE)
    setSubmitted(input)
    setLatest(current => ({
      ...current,
      memberships: [
        ...current.memberships.filter(item => item.body_id !== input.body_id),
        {
          body_type: 'planet',
          body_id: input.body_id,
          system_id: input.target_system_id,
          distance_au: input.distance_au,
          period_days: input.period_days,
        },
      ],
      unassigned: current.unassigned.filter(item => item.body_id !== input.body_id),
    }))
  }

  return (
    <>
      <PlanetSolarSystemEditor
        planetId={planetId}
        memberships={latest}
        loading={loading}
        onReassign={reassign}
        onReload={async () => setReloads(count => count + 1)}
      />
      <output aria-label="Dernière réaffectation">{submitted ? JSON.stringify(submitted) : 'aucune'}</output>
      <output aria-label="Nombre de rechargements">{reloads}</output>
    </>
  )
}

describe('PlanetSolarSystemEditor', () => {
  it('shows the API-derived current parent and decimal orbit values', () => {
    render(<Harness />)

    expect(screen.getByText('Parent orbital actuel : Sol')).toBeInTheDocument()
    expect(screen.getByLabelText('Distance orbitale (UA)')).toHaveValue(1)
    expect(screen.getByLabelText('Période orbitale (jours)')).toHaveValue(365.25)
  })

  it('shows an unassigned planet without inventing a parent', () => {
    render(<Harness planetId="mars" />)

    expect(screen.getByText('Non assignée')).toBeInTheDocument()
    expect(screen.queryByText('Registre cosmique')).not.toBeInTheDocument()
  })

  it('locks a conflicted planet and exposes its API conflict', () => {
    render(<Harness planetId="eris" />)

    expect(screen.getByText(/multiple_membership/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réaffecter l’orbite' })).toBeDisabled()
  })

  it('requires positive complete decimal values and explicit confirmation', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const submit = screen.getByRole('button', { name: 'Réaffecter l’orbite' })
    expect(submit).toBeDisabled()

    await user.selectOptions(screen.getByLabelText('Système solaire cible'), 'kepler')
    await user.clear(screen.getByLabelText('Distance orbitale (UA)'))
    await user.type(screen.getByLabelText('Distance orbitale (UA)'), '0')
    await user.clear(screen.getByLabelText('Période orbitale (jours)'))
    await user.type(screen.getByLabelText('Période orbitale (jours)'), '-2')
    await user.click(screen.getByLabelText('Confirmer la réaffectation orbitale'))

    expect(screen.getByText('La distance orbitale doit être un nombre fini strictement positif.')).toBeInTheDocument()
    expect(screen.getByText('La période orbitale doit être un nombre fini strictement positif.')).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })

  it('preserves editable decimal strings and submits a complete form through the state harness', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.selectOptions(screen.getByLabelText('Système solaire cible'), 'kepler')
    await user.clear(screen.getByLabelText('Distance orbitale (UA)'))
    await user.type(screen.getByLabelText('Distance orbitale (UA)'), '2.50')
    await user.clear(screen.getByLabelText('Période orbitale (jours)'))
    await user.type(screen.getByLabelText('Période orbitale (jours)'), '900.75')
    expect(screen.getByLabelText('Distance orbitale (UA)')).toHaveValue(2.5)
    expect(screen.getByLabelText('Période orbitale (jours)')).toHaveValue(900.75)
    expect(screen.getByLabelText('Aperçu de la réaffectation orbitale')).toHaveTextContent(
      'Sol → Kepler · 2.5 UA · 900.75 jours',
    )

    await user.click(screen.getByLabelText('Confirmer la réaffectation orbitale'))
    await user.click(screen.getByRole('button', { name: 'Réaffecter l’orbite' }))

    expect(screen.getByLabelText('Dernière réaffectation')).toHaveTextContent(
      '{"body_id":"terra","target_system_id":"kepler","distance_au":2.5,"period_days":900.75}',
    )
    expect(screen.getByText('Parent orbital actuel : Kepler')).toBeInTheDocument()
  })

  it.each([
    ['target', async (user: ReturnType<typeof userEvent.setup>) => user.selectOptions(screen.getByLabelText('Système solaire cible'), 'kepler')],
    ['distance', async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText('Distance orbitale (UA)'), '1')],
    ['period', async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText('Période orbitale (jours)'), '1')],
  ])('resets confirmation when %s changes', async (_field, change) => {
    const user = userEvent.setup()
    render(<Harness />)
    const confirmation = screen.getByLabelText('Confirmer la réaffectation orbitale')
    await user.click(confirmation)
    expect(confirmation).toBeChecked()

    await change(user)

    expect(confirmation).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Réaffecter l’orbite' })).toBeDisabled()
  })

  it('locks every mutation control while memberships are loading', () => {
    render(<Harness loading />)

    expect(screen.getByLabelText('Système solaire cible')).toBeDisabled()
    expect(screen.getByLabelText('Distance orbitale (UA)')).toBeDisabled()
    expect(screen.getByLabelText('Période orbitale (jours)')).toBeDisabled()
    expect(screen.getByLabelText('Confirmer la réaffectation orbitale')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Réaffecter l’orbite' })).toBeDisabled()
  })

  it('turns a 409 into a refresh-only action without retrying the reassignment', async () => {
    const user = userEvent.setup()
    render(<Harness conflict409 />)

    await user.selectOptions(screen.getByLabelText('Système solaire cible'), 'kepler')
    await user.click(screen.getByLabelText('Confirmer la réaffectation orbitale'))
    await user.click(screen.getByRole('button', { name: 'Réaffecter l’orbite' }))

    expect(await screen.findByText(ORBIT_REASSIGN_CONFLICT_MESSAGE)).toBeInTheDocument()
    expect(screen.getByLabelText('Dernière réaffectation')).toHaveTextContent('aucune')
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Réaffecter l’orbite' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Recharger les appartenances orbitales' }))
    expect(screen.getByLabelText('Nombre de rechargements')).toHaveTextContent('1')
  })
})
