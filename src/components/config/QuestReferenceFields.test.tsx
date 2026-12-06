import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import QuestReferenceFields from './QuestReferenceFields'

const transport = vi.hoisted(() => ({ getTemplates: vi.fn(), getTemplate: vi.fn(), read: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: transport }))
vi.mock('../../services/dataStudio', () => ({ dataStudioService: transport }))

it('édite une chaîne de quêtes, résout les identifiants des objets et conserve les champs libres', async () => {
  transport.getTemplates.mockImplementation(async (type: string) => ({ templates: type === 'regions' ? ['marais'] : [] }))
  transport.getTemplate.mockResolvedValue({ template: JSON.stringify({ targets: [
    { kind: 'interactable', id: 'balise_first' }, { kind: 'interactable', id: 'balise_second' },
  ] }) })
  transport.read.mockResolvedValue({ rows: [{ cells: { document: { type: 'json', value: '{"id":"glass_shard"}' } } }], next_cursor: null })
  const quest = { quest_id: 'mv', start_npc_id: 900, objectives: [
    { id: 'balise', objective_type: 'interact', target_id: 'balise_first', quantity_required: 2 },
  ], rewards: { items: [{ item_id: 'absent', quantity: 3 }] }, custom: { dialogue: 'intact' } }
  function Editor() {
    const [raw, setRaw] = useState(JSON.stringify({ quests: [quest] }))
    return <><QuestReferenceFields raw={raw} onChange={setRaw}/><output data-testid="raw">{raw}</output></>
  }
  render(<Editor/>)
  fireEvent.click(screen.getByRole('button', { name: 'Charger les références de quête' }))
  const objective = await screen.findByRole('combobox', { name: 'mv · balise' })
  expect(within(objective).getByRole('option', {name:'balise_second'})).toBeTruthy()
  fireEvent.change(objective, { target: { value: 'balise_second' } })
  expect(screen.getByText('Cible absente du catalogue item : absent')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'mv · récompense 1' }), {target:{value:'glass_shard'}})
  const giver = screen.getByRole('textbox', {name:'mv · identifiant du donneur'})
  fireEvent.change(giver, {target:{value:'901'}})
  fireEvent.blur(giver)
  const [saved] = JSON.parse(screen.getByTestId('raw').textContent!).quests
  expect(saved).toEqual({ ...quest, start_npc_id: 901, objectives: [{ ...quest.objectives[0], target_id: 'balise_second' }],
    rewards: {items:[{item_id:'glass_shard', quantity:3}]} })
})
