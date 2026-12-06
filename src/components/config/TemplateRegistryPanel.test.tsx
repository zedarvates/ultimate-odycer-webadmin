import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TemplateRegistryPanel, type RegistryHit } from './TemplateRegistryPanel'

const kelpie: RegistryHit = {
  name: 'kelpie',
  kind: 'creature-template',
  version: '0.1.0',
  status: 'experimental',
  file: 'templates/creatures/kelpie/v0.1.0/template.json',
  sha256: 'b'.repeat(64),
  family: 'creatures',
  style: 'celtic',
  theme: 'water',
  ref: '0123456789abcdef0123456789abcdef01234567',
  tags: ['myth', 'water-creature'],
  experimental: true,
}

describe('TemplateRegistryPanel', () => {
  it('searches with structured filters and imports only as a draft', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn(async () => [kelpie])
    const onImportDraft = vi.fn(async () => undefined)

    render(
      <TemplateRegistryPanel
        defaultFamily="creatures"
        canImportDraft
        onSearch={onSearch}
        onImportDraft={onImportDraft}
      />,
    )

    await user.type(screen.getByLabelText('Recherche'), 'kelpie')
    await user.type(screen.getByLabelText('Style'), 'celtic')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))

    expect(onSearch).toHaveBeenCalledWith({
      q: 'kelpie',
      family: 'creatures',
      style: 'celtic',
      theme: '',
    })
    expect(await screen.findByText('kelpie v0.1.0')).toBeInTheDocument()
    expect(screen.getByText(/myth · water-creature/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Importer en brouillon' }))
    expect(onImportDraft).toHaveBeenCalledWith(kelpie)
    expect(screen.queryByText(/publier/i)).not.toBeInTheDocument()
  })
})
