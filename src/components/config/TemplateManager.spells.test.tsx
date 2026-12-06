import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { it, expect, vi } from 'vitest'
import TemplateManager from './TemplateManager'

const api = vi.hoisted(() => ({ getTemplateTypes:vi.fn(), getTemplates:vi.fn(), getTemplate:vi.fn(), validateTemplate:vi.fn(), updateTemplate:vi.fn() }))
vi.mock('../../services/api', () => ({apiService:api}))
vi.mock('../../contexts/AuthContext', () => ({useAuth:()=>({hasPermission:()=>true})}))
vi.mock('react-i18next', () => ({useTranslation:()=>({t:(key:string)=>key})}))
vi.mock('notistack', () => ({useSnackbar:()=>({enqueueSnackbar:vi.fn()})}))

it('filtre une famille, ouvre le sort, valide, enregistre et rouvre le bon homonyme', async () => {
  const spells = new Map(['mage/fireball','wizard/fireball','sorcerer/fireball'].map(id=>[id,{id:'fireball',description:id}]))
  api.getTemplateTypes.mockResolvedValue({types:['spells']})
  api.getTemplates.mockResolvedValue({templates:[...spells.keys()]})
  api.getTemplate.mockImplementation(async (_type:string,id:string)=>({id,template:JSON.stringify(spells.get(id))}))
  api.validateTemplate.mockResolvedValue({valid:true,errors:[]})
  api.updateTemplate.mockImplementation(async (_type:string,id:string,raw:string)=>{spells.set(id,JSON.parse(raw))})
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/?type=spells']}><TemplateManager/></MemoryRouter></QueryClientProvider>)
  await screen.findByText('wizard/fireball')
  fireEvent.change(screen.getByPlaceholderText('interface.filterId'),{target:{value:'mage/'}})
  expect(screen.queryByText('wizard/fireball')).toBeNull()
  fireEvent.click(screen.getByTitle('Éditer'))
  const modal = within(await screen.findByRole('dialog'))
  const field = modal.getByLabelText('Données JSON') as HTMLTextAreaElement
  await waitFor(()=>expect(field.value).toContain('mage/fireball'))
  const revised = JSON.stringify({id:'fireball',description:'Essai des Marais'})
  fireEvent.change(field,{target:{value:revised}})
  fireEvent.click(modal.getByRole('button',{name:'Valider'}))
  expect(await modal.findByText('Valide')).toBeTruthy()
  fireEvent.click(modal.getByRole('button',{name:'Sauvegarder'}))
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.click(screen.getByTitle('Éditer'))
  await waitFor(()=>expect((screen.getByLabelText('Données JSON') as HTMLTextAreaElement).value).toContain('Essai des Marais'))
  expect(api.updateTemplate).toHaveBeenCalledWith('spells','mage/fireball',revised)
  expect(spells.get('wizard/fireball')?.description).toBe('wizard/fireball')
})
