import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { languages } from '../../i18n/config'
import ServerAddonsHub from './ServerAddonsHub'
import { registrationScope, saveRegistration } from './pendingAddonRegistration'
import { savePackageAttempt } from './pendingAddonPackage'
import { saveLifecycleReadback } from './pendingAddonLifecycle'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), removeAddonManifest: vi.fn() }))
vi.mock('../../services/api', () => ({ default: api }))

const records = [
  { id: 'addon_first', name: 'Premier profil', status: 'available', signature_status: 'verified', package_status: 'admitted', package_sha256: 'a'.repeat(64) },
  { id: 'addon_second', name: 'Second profil', status: 'available', signature_status: 'verified', package_status: 'admitted', package_sha256: 'b'.repeat(64) },
]
const registry = ['server-addons-control-center']
const mutations = {
  register: true, verify: true, enable: 'requires_trusted_signature', disable: true, uninstall: true,
  package: true, package_purge: 'requires_id_and_hash_confirmation', candidate_stage: true,
}
const imported = {
  schema_version: 1, id: 'addon_personnalise', name: 'Profil personnalisé', version: '1.0.0',
  publisher: 'Éditeur de recette', package_sha256: 'd'.repeat(64),
  engine_api: '1.0', permissions: [], capabilities: ['content.read'],
  cpu_budget_ms: 1.5, memory_budget_mb: 16,
  signature: { algorithm: 'ed25519', publisher_key_id: 'qa', value_base64: 'A'.repeat(86) + '==' },
}
const manifestText = JSON.stringify(imported, null, 2) + '\n'
const pendingRegistrationKey = 'webadmin.addons.pending-registration.v1'
const pendingPackageKey = 'webadmin.addons.pending-package.v1'
const pendingLifecycleKey = 'webadmin.addons.pending-lifecycle.v1'

function signInForRecovery(sub: number) {
  const claims = btoa(JSON.stringify({ sub, username: `operator-${sub}`, role: 'admin', exp: Math.floor(Date.now() / 1000) + 60 }))
  sessionStorage.setItem('auth_token', `e30.${claims}.fixture`)
}

async function openRegistration(content: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer un manifeste' }))
  const dialog = screen.getByRole('dialog', { name: 'Enregistrer un manifeste Add-on' })
  const file = { name: 'addon.json', size: content.length, text: async () => content }
  fireEvent.change(dialog.querySelector('input[accept^=".json"]')!, { target: { files: [file] } })
  return within(dialog)
}

function renderHub() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { container, unmount } = render(<QueryClientProvider client={client}><ServerAddonsHub /></QueryClientProvider>)
  return { client, container, unmount }
}

async function setup() {
  const view = renderHub()
  await screen.findByText('Premier profil', { exact: true })
  fireEvent.click(screen.getByRole('tab', { name: 'Cycle de vie' }))
  return view
}

function openProfile(name: string) {
  fireEvent.click(screen.getByRole('tab', { name: /^Catalogue$/ }))
  fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }))
  fireEvent.click(screen.getByRole('tab', { name: 'Cycle de vie' }))
}

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Gestion des paquets Add-ons', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('fr')
    vi.resetAllMocks()
    vi.stubEnv('VITE_ENABLE_MOCK_API', 'false')
    vi.stubGlobal('crypto', {})
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/'
        ? { addons: records, mutations }
        : path.startsWith('/admin/addons/package_health/')
          ? { healthy: true, sbom_ready: true, orphan_entries: 0 }
        : {},
    }))
  })

  it('retrouve les profils par identifiant, version et capacités avec des termes combinés', async () => {
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? {
        addons: [
          { ...records[0], name: 'Économie partagée', version: '2.5.0', engine_api: '9.4',
            capabilities: ['commerce.échange'], permissions: ['market.read'] },
          { ...records[1], version: '1.0.0', engine_api: '8.0' },
        ],
        mutations,
      } : {},
    }))
    renderHub()
    await screen.findByText('Économie partagée', { exact: true })
    fireEvent.click(screen.getByRole('tab', { name: /^Catalogue$/ }))
    const search = screen.getByRole('textbox', { name: 'Rechercher un addon' })

    for (const value of ['addon_first', 'v2.5.0    economie', 'commerce.echange 9.4 market.read']) {
      fireEvent.change(search, { target: { value } })
      expect(screen.getByRole('button', { name: /addon_first/ })).toBeVisible()
      expect(screen.queryByRole('button', { name: /addon_second/ })).not.toBeInTheDocument()
    }

    fireEvent.change(search, { target: { value: 'addon_first 8.0' } })
    expect(screen.getByText('Aucun addon ne correspond au filtre courant.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.getByRole('button', { name: /addon_second/ })).toBeVisible()
  })

  it('garde la progression et le résultat de l’admission sur le profil d’origine', async () => {
    let finishUpload = () => {}
    api.post.mockReturnValue(new Promise((resolve) => {
      finishUpload = () => resolve({ data: { success: true, id: records[0].id, package_status: 'admitted' } })
    }))
    const { container } = await setup()
    const file = new File(['archive'], 'premier.zip', { type: 'application/zip' })
    fireEvent.change(container.querySelector('input[type=file][accept^=".zip"]')!, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Admettre en quarantaine' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/admin/addons/package/addon_first', file, expect.objectContaining({ timeout: 30_000 }),
    ))

    openProfile('Second profil')
    expect(await screen.findByText('Opération en cours pour Premier profil.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Admettre en quarantaine' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Purger la quarantaine' })).toBeDisabled()

    await act(async () => finishUpload())
    await waitFor(() => expect(screen.queryByText(/Opération en cours/)).not.toBeInTheDocument())
    expect(screen.queryByText(/Package admis en quarantaine/)).not.toBeInTheDocument()

    openProfile('Premier profil')
    expect(screen.getByText(/Package admis en quarantaine/)).toBeVisible()
    expect(screen.queryByText(/premier\.zip/)).not.toBeInTheDocument()
  })

  it('bloque une purge si le hash du profil change après l’ouverture de la confirmation', async () => {
    const { client } = await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Purger la quarantaine' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox', { name: 'Identifiant de confirmation' }), { target: { value: records[0].id } })
    const confirm = dialog.getByRole('button', { name: 'Confirmer la purge' })
    expect(confirm).toBeEnabled()

    await act(async () => {
      client.setQueryData(registry, {
        source: 'server', records: [{ ...records[0], package_sha256: 'c'.repeat(64) }, records[1]],
        mutations,
      })
    })
    expect(await dialog.findByText(/Le profil ou le hash signé a changé/)).toBeVisible()
    expect(dialog.getByText(`Hash signé : ${records[0].package_sha256}`)).toBeVisible()
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('ne montre le refus de préparation que sur le profil qui a lancé l’opération', async () => {
    let rejectStage: (error: Error) => void = () => {}
    api.post.mockReturnValue(new Promise<void>((_resolve, reject) => { rejectStage = reject }))
    await setup()
    const prepare = screen.getByRole('button', { name: 'Préparer le candidat' })
    await waitFor(() => expect(prepare).toBeEnabled())
    fireEvent.click(prepare)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/admin/addons/candidate_stage/addon_first',
      { confirm_id: records[0].id, expected_package_sha256: records[0].package_sha256, target: 'sandbox' },
    ))
    openProfile('Second profil')
    await act(async () => rejectStage(new Error('refus du serveur')))
    await waitFor(() => expect(screen.queryByText(/Opération en cours/)).not.toBeInTheDocument())
    expect(screen.queryByText(/Préparation refusée/)).not.toBeInTheDocument()
    openProfile('Premier profil')
    expect(screen.getByText(/Préparation refusée/)).toBeVisible()
  })

  it('distingue le chargement, l’échec initial et une réponse vide valide', async () => {
    let rejectLoad: (error: Error) => void = () => {}
    api.get.mockReturnValueOnce(new Promise<never>((_resolve, reject) => { rejectLoad = reject }))
    api.get.mockResolvedValueOnce({ data: { success: true, addons: [] } })
    renderHub()
    expect(screen.getAllByText('CHARGEMENT DU REGISTRE').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Mode démonstration/)).not.toBeInTheDocument()
    expect(screen.queryByText('Profils déclarés')).not.toBeInTheDocument()

    await act(async () => rejectLoad(new Error('serveur indisponible')))
    expect(await screen.findByText(/Impossible de charger le registre/)).toBeVisible()
    expect(screen.queryByText(/Le registre durable est vide/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /^Catalogue$/ }))
    if (import.meta.env.VITE_ODYCER_BEDROCK_PREVIEW === 'true') {
      fireEvent.click(await screen.findByRole('button', { name: 'Analyser un fichier Bedrock' }))
      expect(await screen.findByRole('button', { name: 'Ouvrir server.properties' })).toBeVisible()
    } else {
      expect(screen.queryByRole('button', { name: 'Analyser un fichier Bedrock' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('tab', { name: 'Compatibilité & droits' }))
      expect(screen.queryByRole('button', { name: 'Ouvrir server.properties' })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('table', { name: 'Matrice de compatibilité des addons' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(/Le registre durable est vide/)).toBeVisible()
    expect(screen.queryByText(/Impossible de charger le registre/)).not.toBeInTheDocument()
  })

  it.each(languages)('localise l’échec initial et conserve le catalogue en %s', async (locale) => {
    await i18n.changeLanguage(locale)
    const message = (key: string) => i18n.t('addonRegistration.' + key)
    api.get.mockRejectedValueOnce(new Error('registre indisponible'))
    api.get.mockResolvedValueOnce({ data: { success: true, addons: [] } })
    renderHub()

    expect(await screen.findByText(message('registryLoadFailed'))).toBeVisible()
    expect(screen.queryByText(message('empty'))).not.toBeInTheDocument()
    expect(screen.queryByText('Aucun profil à afficher pour cette section.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: message('catalogTab') }))
    expect(await screen.findByRole('region', { name: message('catalogRegion') })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: message('registryRetry') }))
    expect(await screen.findByText(message('empty'))).toBeVisible()
    expect(screen.queryByText(message('registryLoadFailed'))).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('respecte Retry-After après rechargement et relit le registre sans écrire', async () => {
    vi.useFakeTimers()
    try {
      signInForRecovery(1)
      api.get.mockRejectedValueOnce({ isAxiosError: true, response: {
        status: 429, headers: { 'retry-after': '5' },
      } })
      api.get.mockResolvedValue({ data: { success: true, addons: [] } })
      const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
      const path = '/admin/addons/'
      const reads = () => api.get.mock.calls.filter(([route]) => route === path).length
      const notice = /Le registre sera actualisé automatiquement/
      const refresh = () => screen.getByRole('button', { name: 'Actualiser l’inventaire des addons' })
      const view = renderHub()
      await tick(1)
      expect(reads()).toBe(1)
      expect(screen.getByText(notice)).toBeVisible()
      expect(refresh()).toBeDisabled()
      view.unmount()

      renderHub()
      await tick(1)
      expect(refresh()).toBeDisabled()
      fireEvent.click(refresh())
      await tick(4900)
      expect(reads()).toBe(1)
      await tick(100)
      expect(reads()).toBe(2)
      await tick(5)
      expect(screen.queryByText(notice)).not.toBeInTheDocument()
      expect(screen.getByText(/Le registre durable est vide/)).toBeVisible()
      expect(api.post).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('suspend les vérifications en attente et relit une seule fois au retour sur l’onglet', async () => {
    vi.useFakeTimers()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    try {
      signInForRecovery(1)
      const scope = registrationScope()
      saveRegistration(scope, { id: imported.id, version: imported.version, packageSha256: imported.package_sha256 })
      savePackageAttempt(scope, { addonId: records[0].id, packageSha256: records[0].package_sha256 })
      saveLifecycleReadback(scope, { addonId: records[1].id, action: 'remove' })
      const retryError = { isAxiosError: true, response: { status: 429, headers: { 'retry-after': '5' } } }
      api.get.mockRejectedValueOnce(retryError)
      const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
      const reads = () => api.get.mock.calls.filter(([route]) => route === '/admin/addons/').length
      const pendingButtons = () => [
        ...screen.getAllByRole('button', { name: i18n.t('addonRegistration.recheck') }),
        screen.getByRole('button', { name: i18n.t('addonZip.recheck') }),
      ]
      const visible = () => fireEvent(document, new Event('visibilitychange'))
      const view = renderHub()
      await tick(1)
      expect(pendingButtons()).toHaveLength(3)
      expect(reads()).toBe(1)
      const before = api.get.mock.calls.length
      for (const button of pendingButtons()) {
        expect(button).toBeDisabled()
        fireEvent.click(button)
      }
      visible()
      await tick(1)
      expect(api.get).toHaveBeenCalledTimes(before)
      view.unmount()

      renderHub()
      await tick(1)
      expect(pendingButtons().every(button => (button as HTMLButtonElement).disabled)).toBe(true)
      expect(api.get).toHaveBeenCalledTimes(before)

      // Advance the clock without delivering the backgrounded tab's timer.
      vi.setSystemTime(Date.now() + 5_000)
      visible()
      visible()
      await tick(5)
      expect(reads()).toBe(2)
      expect(screen.queryByText(/Le registre sera actualisé automatiquement/)).not.toBeInTheDocument()
      for (const button of pendingButtons()) expect(button).toBeEnabled()
      expect(api.post).not.toHaveBeenCalled()
      expect(api.removeAddonManifest).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(pendingRegistrationKey)).not.toBeNull()
      expect(sessionStorage.getItem(pendingPackageKey)).not.toBeNull()
      expect(sessionStorage.getItem(pendingLifecycleKey)).not.toBeNull()
    } finally {
      vi.restoreAllMocks()
      vi.useRealTimers()
    }
  })

  it('suspend les opérations après un échec d’actualisation et les rétablit après une lecture valide', async () => {
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    fireEvent.change(input, { target: { files: [new File(['archive'], 'premier.zip')] } })
    const admit = screen.getByRole('button', { name: 'Admettre en quarantaine' })
    expect(admit).toBeEnabled()
    api.get.mockRejectedValueOnce(new Error('registre indisponible'))
    fireEvent.click(screen.getByRole('button', { name: 'Actualiser l’inventaire des addons' }))

    expect(await screen.findByText(/Les opérations sont suspendues/)).toBeVisible()
    expect(screen.queryByText(/Registre persistant connecté/)).not.toBeInTheDocument()
    expect(admit).toBeDisabled()
    expect(input).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Purger la quarantaine' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Préparer le candidat' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Vérifier la signature et le paquet' })).toBeDisabled()
    fireEvent.click(admit)
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(admit).toBeEnabled())
    expect(screen.queryByText(/Les opérations sont suspendues/)).not.toBeInTheDocument()
  })

  it('traite une réponse 200 sans liste de profils comme une erreur', async () => {
    api.get.mockResolvedValueOnce({ data: { success: true } })
    renderHub()
    expect(await screen.findByText(/Impossible de charger le registre/)).toBeVisible()
    expect(screen.queryByText(/Le registre durable est vide/)).not.toBeInTheDocument()
  })

  it('affiche la démonstration seulement quand le mode aperçu est activé', async () => {
    vi.stubEnv('VITE_ENABLE_MOCK_API', 'true')
    api.get.mockRejectedValueOnce(new Error('pas de serveur'))
    renderHub()
    expect(await screen.findByText('Mode démonstration sans serveur.')).toBeVisible()
    expect(screen.queryByText(/Registre persistant connecté/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer un manifeste' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Cycle de vie' }))
    expect(screen.getByRole('button', { name: 'Admettre en quarantaine' })).toBeDisabled()
  })

  it('soumet le manifeste original après confirmation et ouvre le profil réellement relu', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [], mutations } })
    api.post.mockImplementationOnce(async () => {
      api.get.mockResolvedValueOnce({
        data: { addons: [{ ...imported, status: 'registered', signature_status: 'pending', package_status: 'missing' }], mutations },
      })
      return { data: { success: true, status: 'addon_registered', id: imported.id, signature_status: 'pending', quarantined: true } }
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    expect(await dialog.findByText(imported.publisher)).toBeVisible()
    expect(dialog.getByText(imported.package_sha256)).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))
    expect(await screen.findByText(/enregistré en quarantaine/)).toBeVisible()
    expect(await screen.findByText('Archive de Profil personnalisé')).toBeVisible()
    expect(api.post).toHaveBeenCalledWith(
      '/admin/addons/register', manifestText,
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }),
    )
  })



  it('calcule le SHA-256 du ZIP dans le navigateur et garde le brouillon non signé', async () => {
    renderHub()
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer un manifeste' }))
    const registration = screen.getByRole('dialog')
    const dialog = within(registration)
    const input = registration.querySelector('input[accept^=".zip"]')!
    const link = () => dialog.getByRole('link', { name: 'Télécharger un brouillon de manifeste' })
    const download = () => JSON.parse(decodeURIComponent(link().getAttribute('href')!.split(',')[1]))
    const blankHref = link().getAttribute('href')
    const emptyDraft = download()
    const bytes = new TextEncoder().encode('abc').buffer
    const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    let finishRead!: (buffer: ArrayBuffer) => void
    const pending = new Promise<ArrayBuffer>((resolve) => { finishRead = resolve })

    fireEvent.change(input, { target: { files: [{ name: 'premier.ZIP', size: 3, arrayBuffer: () => pending }] } })
    expect(dialog.getByText('Calcul du SHA-256…')).toBeVisible()
    expect(registration.querySelector('[download]')).not.toHaveAttribute('href')
    fireEvent.change(input, { target: { files: [{ name: 'dernier.ZIP', size: 3, arrayBuffer: async () => bytes }] } })
    expect(await dialog.findByText(sha256)).toHaveAttribute('dir', 'ltr')
    expect(dialog.getByText('dernier.ZIP')).toBeVisible()
    await act(async () => finishRead(new ArrayBuffer(3)))
    expect(dialog.queryByText('premier.ZIP')).not.toBeInTheDocument()
    expect(download()).toEqual({ ...emptyDraft, package_sha256: sha256 })
    expect(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' })).toBeDisabled()

    fireEvent.click(dialog.getByRole('button', { name: 'Effacer la sélection du ZIP' }))
    expect(link()).toHaveAttribute('href', blankHref)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('applique la limite du serveur avant de lire un ZIP pour le brouillon', async () => {
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: records, mutations, package_limits: { archive_bytes: 8 } } : {},
    }))
    renderHub()
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer un manifeste' }))
    const registration = screen.getByRole('dialog')
    const dialog = within(registration)
    const input = registration.querySelector('input[accept^=".zip"]')!
    const arrayBuffer = vi.fn()
    for (const [name, size, message] of [
      ['add-on.txt', 3, /extension .zip/],
      ['add-on.zip', 0, /fichier ZIP choisi est vide/],
      ['add-on.zip', 9, /8 o fixée par le serveur/],
    ] as const) {
      fireEvent.change(input, { target: { files: [{ name, size, arrayBuffer }] } })
      expect(dialog.getByRole('alert')).toHaveTextContent(message)
    }
    expect(arrayBuffer).not.toHaveBeenCalled()
    fireEvent.change(input, {
      target: { files: [{ name: 'add-on.zip', size: 8, arrayBuffer: async () => { throw new Error('read') } }] },
    })
    expect(await dialog.findByText(/Le navigateur n’a pas pu calculer/)).toBeVisible()
    expect(dialog.getByRole('link', { name: 'Télécharger un brouillon de manifeste' })).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })


  it('attend la lecture du ZIP et bloque un manifeste dont le SHA-256 diffère', async () => {
    renderHub()
    const bytes = new TextEncoder().encode('abc').buffer
    const digest = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    const content = JSON.stringify({ ...imported, package_sha256: digest.toUpperCase() })
    const dialog = await openRegistration(content)
    const confirm = dialog.getByRole('button', { name: 'Confirmer l’enregistrement' })
    await waitFor(() => expect(confirm).toBeEnabled())
    const zip = screen.getByRole('dialog').querySelector('input[accept^=".zip"]')!
    let finishRead!: (buffer: ArrayBuffer) => void
    const pending = new Promise<ArrayBuffer>((resolve) => { finishRead = resolve })

    fireEvent.change(zip, { target: { files: [{ name: 'autre.zip', size: 3, arrayBuffer: () => pending }] } })
    expect(confirm).toBeDisabled()
    expect(dialog.getByText('Calcul du SHA-256…')).toBeVisible()
    await act(async () => finishRead(new ArrayBuffer(3)))
    expect(await dialog.findByText(/Le SHA-256 du ZIP diffère/)).toBeVisible()
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.change(zip, { target: { files: [{ name: 'correct.zip', size: 3, arrayBuffer: async () => bytes }] } })
    expect(await dialog.findByText('SHA-256 conforme au manifeste signé.')).toBeVisible()
    expect(confirm).toBeEnabled()
    expect(dialog.queryByText(/Le SHA-256 du ZIP diffère/)).not.toBeInTheDocument()
  })

  it('compare un ZIP déjà lu au manifeste choisi ensuite et permet de retirer le ZIP', async () => {
    renderHub()
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer un manifeste' }))
    const registration = screen.getByRole('dialog')
    const dialog = within(registration)
    const zip = registration.querySelector('input[accept^=".zip"]')!
    const json = registration.querySelector('input[accept^=".json"]')!
    const confirm = dialog.getByRole('button', { name: 'Confirmer l’enregistrement' })
    const offerZip = (arrayBuffer: () => Promise<ArrayBuffer>) => {
      fireEvent.change(zip, { target: { files: [{ name: 'add-on.zip', size: 3, arrayBuffer }] } })
    }

    offerZip(async () => new ArrayBuffer(3))
    expect(await dialog.findByText('add-on.zip')).toBeVisible()
    expect(confirm).toBeDisabled()
    fireEvent.change(json, { target: { files: [{ size: manifestText.length, text: async () => manifestText }] } })
    expect(await dialog.findByText(/Le SHA-256 du ZIP diffère/)).toBeVisible()
    expect(confirm).toBeDisabled()

    offerZip(async () => { throw new Error('read') })
    expect(await dialog.findByText(/Le navigateur n’a pas pu calculer/)).toBeVisible()
    expect(confirm).toBeDisabled()
    fireEvent.click(dialog.getByRole('button', { name: 'Effacer la sélection du ZIP' }))
    expect(confirm).toBeEnabled()
    expect(dialog.getByText(imported.package_sha256)).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('fournit un brouillon local et bloque les champs invalides avant l’envoi', async () => {
    renderHub()
    const dialog = await openRegistration(JSON.stringify({ ...imported, signature: undefined }))
    const confirm = dialog.getByRole('button', { name: 'Confirmer l’enregistrement' })
    expect(await dialog.findByText(/Ajoutez une enveloppe de signature Ed25519/)).toBeVisible()
    expect(confirm).toBeDisabled()

    const link = dialog.getByRole('link', { name: 'Télécharger un brouillon de manifeste' })
    expect(link).toHaveAttribute('download', 'addon-manifest.draft.json')
    const draft = JSON.parse(decodeURIComponent(link.getAttribute('href')!.split(',')[1]))
    expect(draft).toMatchObject({
      schema_version: 1, id: 'addon_example', package_sha256: '', permissions: [],
      capabilities: ['content.read'], signature: { algorithm: 'ed25519', publisher_key_id: '', value_base64: '' },
    })

    const input = screen.getByRole('dialog').querySelector('input[accept^=".json"]')!
    const offer = (manifest: object) => {
      const content = JSON.stringify(manifest)
      const file = { name: 'addon.json', size: content.length, text: async () => content }
      fireEvent.change(input, { target: { files: [file] } })
    }
    for (const [invalid, message] of [
      [{ id: 'addon_../escape' }, /Commencez l’identifiant par addon_/],
      [{ name: 'é'.repeat(81) }, /chacun limité à 160 octets UTF-8/],
      [{ version: '1.0.0-rc.01' }, /Utilisez une version sémantique/],
      [{ engine_api: '01.0' }, /Renseignez engine_api/],
      [{ package_sha256: 'abc' }, /64 caractères hexadécimaux/],
      [{ permissions: ['not a token'] }, /Renseignez dans permissions/],
      [{ capabilities: [] }, /Renseignez dans capabilities/],
      [{ cpu_budget_ms: 51 }, /Renseignez dans cpu_budget_ms/],
      [{ memory_budget_mb: 1.5 }, /Renseignez dans memory_budget_mb/],
      [{ signature: { ...imported.signature, value_base64: 'A'.repeat(86) + '=A' } }, /Ajoutez une enveloppe de signature Ed25519/],
    ] as const) {
      offer({ ...imported, ...invalid })
      expect(await dialog.findByText(message)).toBeVisible()
      expect(confirm).toBeDisabled()
    }
    offer(draft)
    expect(await dialog.findByText(/Renseignez le nom et l’éditeur/)).toBeVisible()
    expect(confirm).toBeDisabled()
    offer({ ...imported, version: '1.0.0-rc.1+build.007', engine_api: '2.1.0', permissions: ['world:read', 'world/read'] })
    expect(await dialog.findByText('1.0.0-rc.1+build.007')).toBeVisible()
    expect(confirm).toBeEnabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('provides registration messages with matching placeholders in every interface language', () => {
    const source = i18n.getResourceBundle('en', 'translation').addonRegistration as Record<string, string>
    const keys = Object.keys(source).sort()
    expect(keys).toContain('readback')
    expect(keys).toContain('invalidManifestSignature')
    for (const [locale] of languages) {
      const messages = i18n.getResourceBundle(locale, 'translation').addonRegistration as Record<string, string>
      expect(Object.keys(messages).sort()).toEqual(keys)
      for (const key of keys) {
        expect(messages[key]?.trim()).toBeTruthy()
        expect(messages[key].match(/{{\w+}}/g)?.sort()).toEqual(source[key].match(/{{\w+}}/g)?.sort())
      }
    }
  })

  it('updates the import and its recovery notices in place and retains the original JSON', async () => {
    let registryState: 'empty' | 'offline' | 'confirmed' = 'empty'
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: {} }
      if (registryState === 'offline') throw new Error('registry offline after write')
      return { data: { addons: registryState === 'confirmed' ? [{ ...imported, status: 'registered' }] : [], mutations } }
    })
    api.post.mockImplementationOnce(async () => {
      registryState = 'offline'
      throw new Error('response lost')
    })

    renderHub()
    const original = await openRegistration('{invalid')
    expect(await original.findByText('Le fichier contient du JSON invalide.')).toBeVisible()
    await act(() => i18n.changeLanguage('ar'))
    const dialog = screen.getByRole('dialog', { name: 'تسجيل بيان إضافة' })
    expect(within(dialog).getByText('يحتوي الملف على JSON غير صالح.')).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'تأكيد التسجيل' })).toBeDisabled()

    const file = { name: 'addon.json', size: manifestText.length, text: async () => manifestText }
    fireEvent.change(dialog.querySelector('input[accept^=".json"]')!, { target: { files: [file] } })
    expect(await within(dialog).findByText(imported.package_sha256)).toHaveAttribute('dir', 'ltr')
    expect(within(dialog).getByText(imported.id)).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()

    await act(() => i18n.changeLanguage('ja'))
    expect(screen.getByRole('dialog', { name: 'アドオンのマニフェストを登録' })).toBe(dialog)
    expect(within(dialog).getByText(imported.package_sha256)).toBeVisible()
    expect(within(dialog).getByRole('button', { name: '登録を確定' })).toBeEnabled()
    expect(api.post).not.toHaveBeenCalled()
    await act(() => i18n.changeLanguage('ar'))

    fireEvent.click(within(dialog).getByRole('button', { name: 'تأكيد التسجيل' }))
    expect(await screen.findByText(/لم يؤكد الخادم تسجيل/)).toBeVisible()
    await act(() => i18n.changeLanguage('en'))
    expect(await screen.findByText(/The server did not confirm registration of addon_personnalise/)).toBeVisible()
    registryState = 'confirmed'
    const recheck = screen.getByRole('button', { name: 'Check the registry' })
    await waitFor(() => expect(recheck).toBeEnabled())
    fireEvent.click(recheck)
    expect(await screen.findByText(/Manifest addon_personnalise was found in the registry/)).toBeVisible()
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      '/admin/addons/register', manifestText,
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }),
    )
  })

  it('vérifie la version et le SHA-256 après un accusé de réception, sans renvoyer le manifeste', async () => {
    let registryState: 'empty' | 'offline' | 'wrong-hash' | 'wrong-version' | 'ready' = 'empty'
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: {} }
      if (registryState === 'offline') throw new Error('registry offline after write')
      const addon = {
        ...imported,
        status: 'registered',
        version: registryState === 'wrong-version' ? '1.0.1' : imported.version,
        package_sha256: registryState === 'wrong-hash' ? 'e'.repeat(64) : imported.package_sha256.toUpperCase(),
      }
      return { data: { addons: registryState === 'empty' ? [] : [addon], mutations } }
    })
    api.post.mockImplementationOnce(async () => {
      registryState = 'offline'
      return { data: { success: true, status: 'addon_registered', id: imported.id } }
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))

    await screen.findByText(/Le serveur a accepté le manifeste.*Sa version et son empreinte restent à vérifier/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Catalogue$/ })).toHaveAttribute('aria-selected', 'true')

    for (const mismatch of ['wrong-hash', 'wrong-version'] as const) {
      registryState = mismatch
      fireEvent.click(screen.getByRole('button', { name: 'Vérifier dans le registre' }))
      await screen.findByRole('button', { name: /addon_personnalise.*Profil personnalisé/ })
      await waitFor(() => expect(screen.getByRole('button', { name: 'Vérifier dans le registre' })).toBeEnabled())
      expect(screen.queryByText('Archive de Profil personnalisé')).not.toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /^Catalogue$/ })).toHaveAttribute('aria-selected', 'true')
    }

    registryState = 'ready'
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier dans le registre' }))
    expect(await screen.findByText('Archive de Profil personnalisé')).toBeVisible()
    expect(screen.getByText('Manifeste addon_personnalise enregistré.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('conserve le manifeste pour correction si l’identifiant existe déjà', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409 } })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))
    expect(await dialog.findByText('Cet identifiant figure déjà dans le registre.')).toBeVisible()
    expect(dialog.getByText(imported.id)).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('retrouve le manifeste exact après une coupure pendant l’enregistrement sans le renvoyer', async () => {
    let registryState: 'empty' | 'offline' | 'ready' = 'empty'
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: {} }
      if (registryState === 'offline') throw new Error('registry offline after write')
      return { data: { addons: registryState === 'ready' ? [{ ...imported, status: 'registered' }] : [], mutations } }
    })
    api.post.mockImplementationOnce(async () => {
      registryState = 'offline'
      throw new Error('Connection reset')
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))

    expect(await screen.findByText(/Le serveur n’a pas confirmé l’enregistrement de addon_personnalise/)).toBeVisible()
    const recheck = screen.getByRole('button', { name: 'Vérifier dans le registre' })
    await waitFor(() => expect(recheck).toBeEnabled())
    registryState = 'ready'
    fireEvent.click(recheck)
    expect(await screen.findByText(/Manifeste addon_personnalise retrouvé dans le registre/)).toBeVisible()
    expect(await screen.findByText('Archive de Profil personnalisé')).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('reprend la vérification après rechargement, sans conserver le document ni renvoyer le POST', async () => {
    signInForRecovery(1)
    let registryState: 'empty' | 'offline' | 'ready' = 'empty'
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: {} }
      if (registryState === 'offline') throw new Error('registry offline after write')
      return { data: { addons: registryState === 'ready' ? [{ ...imported, status: 'registered' }] : [], mutations } }
    })
    api.post.mockImplementationOnce(async () => {
      registryState = 'offline'
      throw new Error('Connection reset')
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))
    await screen.findByText(/Le serveur n’a pas confirmé l’enregistrement de addon_personnalise/)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Vérifier dans le registre' })).toBeEnabled())

    const saved = JSON.parse(sessionStorage.getItem(pendingRegistrationKey) ?? '{}')
    expect(saved.manifest).toEqual({ id: imported.id, version: imported.version, packageSha256: imported.package_sha256 })
    expect(JSON.stringify(saved)).not.toContain(imported.publisher)
    expect(JSON.stringify(saved)).not.toContain(sessionStorage.getItem('auth_token'))
    cleanup()
    registryState = 'ready'
    renderHub()
    expect(await screen.findByText(/Le serveur n’a pas confirmé l’enregistrement de addon_personnalise/)).toBeVisible()
    expect(screen.getByRole('tab', { name: /^Catalogue$/ })).toHaveAttribute('aria-selected', 'true')
    const recheck = screen.getByRole('button', { name: 'Vérifier dans le registre' })
    await waitFor(() => expect(recheck).toBeEnabled())
    fireEvent.click(recheck)
    expect(await screen.findByText('Archive de Profil personnalisé')).toBeVisible()
    expect(sessionStorage.getItem(pendingRegistrationKey)).toBeNull()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('mémorise la tentative avant le POST et la masque aux autres comptes ou serveurs', async () => {
    signInForRecovery(1)
    api.post.mockImplementationOnce(async () => {
      const saved = JSON.parse(sessionStorage.getItem(pendingRegistrationKey) ?? '{}')
      expect(saved.manifest.id).toBe(imported.id)
      expect(saved.acknowledged).toBe(false)
      return new Promise(() => undefined)
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))

    cleanup()
    signInForRecovery(2)
    renderHub()
    await screen.findByText('Premier profil', { exact: true })
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()

    cleanup()
    signInForRecovery(1)
    sessionStorage.setItem('webadmin.server.connection.v1', JSON.stringify({
      host: 'different.example', port: 8082, protocol: 'https', mode: 'relay',
    }))
    renderHub()
    await screen.findByText('Premier profil', { exact: true })
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it.each([
    { addons: [], message: /Le registre ne contient pas encore addon_personnalise/ },
    { addons: [{ ...imported, version: '1.0.1', status: 'registered' }], message: /version ou une empreinte différente/ },
  ])('explique un résultat non correspondant après une réponse HTTP ambiguë', async ({ addons, message }) => {
    api.get.mockResolvedValueOnce({ data: { addons: [], mutations } })
    api.post.mockImplementationOnce(async () => {
      api.get.mockResolvedValueOnce({ data: { addons, mutations } })
      throw { response: { status: 502 } }
    })
    renderHub()
    const dialog = await openRegistration(manifestText)
    await dialog.findByText(imported.name)
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' }))

    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.queryByText(/retrouvé dans le registre/)).not.toBeInTheDocument()
    expect(screen.queryByText('Archive de Profil personnalisé')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Enregistrer un manifeste' })).toBeEnabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('refuse un fichier illisible avant toute requête d’enregistrement', async () => {
    renderHub()
    const dialog = await openRegistration('{"schema_version":')
    expect(await dialog.findByText('Le fichier contient du JSON invalide.')).toBeVisible()
    expect(dialog.getByRole('button', { name: 'Confirmer l’enregistrement' })).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('affiche le verdict de confiance sur le profil vérifié', async () => {
    api.post.mockResolvedValueOnce({
      data: { success: true, id: records[0].id, signature_reason: 'unknown_key',
        package_reason: 'package_not_uploaded', activation_ready: false, auto_disabled: false },
    })
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier la signature et le paquet' }))
    expect(await screen.findByText(/Vérification terminée.*Clé éditeur inconnue.*Aucun package déposé/)).toBeVisible()
    expect(api.post).toHaveBeenCalledWith('/admin/addons/verify/addon_first', {})
    openProfile('Second profil')
    expect(screen.queryByText(/Vérification terminée/)).not.toBeInTheDocument()
  })

  it('confirme le contrôle d’un profil actif avant de transmettre la requête', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'active' }, records[1]], mutations } })
    api.post.mockImplementationOnce(async () => {
      api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'disabled' }, records[1]], mutations } })
      return { data: { success: true, id: records[0].id, signature_reason: 'key_revoked',
        package_reason: 'artifacts_verified', activation_ready: false, auto_disabled: true } }
    })
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier la signature et le paquet' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Vérifier le profil actif' }))
    expect(dialog.getByText(/peut désactiver addon_first/)).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer la vérification' }))
    expect(await screen.findByText(/Clé éditeur révoquée.*Le serveur a désactivé le profil/)).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('bloque l’activation d’un profil dont le paquet a disparu', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'registered', package_status: 'missing' }], mutations } })
    await setup()
    const activate = screen.getByRole('button', { name: 'Activer dans le registre' })
    expect(activate).toBeDisabled()
    expect(screen.getByText('Un paquet admis avec un SBOM vérifié et une quarantaine intègre est requis.')).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('confirme et relit les états actif et désactivé du même profil', async () => {
    const reply = (status: string) => ({ data: { addons: [{ ...records[0], status }], mutations } })
    api.get.mockResolvedValueOnce(reply('registered'))
    for (const status of ['active', 'disabled']) {
      api.post.mockImplementationOnce(async () => {
        api.get.mockResolvedValueOnce(reply(status))
        return { data: { success: true, id: records[0].id, status } }
      })
    }
    await setup()
    const activate = screen.getByRole('button', { name: 'Activer dans le registre' })
    await waitFor(() => expect(activate).toBeEnabled())
    fireEvent.click(activate)
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmer le changement d’état' }))
    expect(await screen.findByText('Profil actif dans le registre.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Désactiver dans le registre' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmer le changement d’état' }))
    expect(await screen.findByText('Profil désactivé dans le registre.')).toBeVisible()
    expect(api.post.mock.calls).toEqual([
      ['/admin/addons/enable/addon_first', {}],
      ['/admin/addons/disable/addon_first', {}],
    ])
  })

  it.each(['unavailable', 'missing', 'different-state', 'different-version'] as const)(
    'ne confirme pas l’activation si la relecture est %s',
    async (result) => {
      const profile = { ...records[0], status: 'registered', version: '1.0.0' }
      let accepted = false
      api.get.mockImplementation(async (path: string) => {
        if (path !== '/admin/addons/') return { data: { healthy: true, sbom_ready: true, orphan_entries: 0 } }
        if (!accepted) return { data: { addons: [profile], mutations } }
        if (result === 'unavailable') throw { response: { status: 503 } }
        if (result === 'missing') return { data: { addons: [], mutations } }
        const observed = result === 'different-state' ? profile : { ...profile, status: 'active', version: '2.0.0' }
        return { data: { addons: [observed], mutations } }
      })
      api.post.mockImplementationOnce(async () => {
        accepted = true
        return { data: { success: true, id: profile.id, status: 'active' } }
      })
      await setup()
      const activate = screen.getByRole('button', { name: 'Activer dans le registre' })
      await waitFor(() => expect(activate).toBeEnabled())
      fireEvent.click(activate)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmer le changement d’état' }))
      expect(await screen.findByText(/Le changement d’état reste à vérifier/)).toBeVisible()
      expect(screen.queryByText('Profil actif dans le registre.')).not.toBeInTheDocument()
      await act(async () => { await i18n.changeLanguage('en') })
      expect(screen.getByText(/The requested state is still unconfirmed/)).toBeVisible()
      expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/addons/enable/addon_first', {})
    },
  )

  it('invalide une activation ouverte si la version change avec le même SHA-256', async () => {
    const profile = { ...records[0], status: 'registered', version: '1.0.0' }
    api.get.mockResolvedValueOnce({ data: { addons: [profile], mutations } })
    const { client } = await setup()
    const activate = screen.getByRole('button', { name: 'Activer dans le registre' })
    await waitFor(() => expect(activate).toBeEnabled())
    fireEvent.click(activate)
    const dialog = within(screen.getByRole('dialog', { name: 'Activer dans le registre' }))
    expect(dialog.getByText(profile.id)).toHaveAttribute('dir', 'ltr')
    expect(dialog.getByText(profile.version)).toBeVisible()
    expect(dialog.getByText(profile.package_sha256)).toBeVisible()
    const confirm = dialog.getByRole('button', { name: 'Confirmer le changement d’état' })
    expect(confirm).toBeEnabled()
    await act(async () => {
      client.setQueryData(registry, {
        source: 'server', records: [{ ...profile, version: '2.0.0' }], mutations,
      })
    })
    expect(await dialog.findByText(/sa version, son état ou son SHA-256 a changé/)).toBeVisible()
    expect(confirm).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('relit une activation incertaine sans renvoyer le POST', async () => {
    const profile = { ...records[0], status: 'registered', version: '1.0.0' }
    let observed: typeof profile | null = profile
    let unavailable = false
    let completeRead: (() => void) | undefined
    let holdRead = false
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: { healthy: true, sbom_ready: true, orphan_entries: 0 } }
      if (holdRead) await new Promise<void>((resolve) => { completeRead = resolve })
      if (unavailable) throw new Error('registry unavailable')
      return { data: { addons: observed ? [observed, records[1]] : [records[1]], mutations } }
    })
    api.post.mockRejectedValueOnce({ response: { status: 502 } })
    await setup()
    const activate = screen.getByRole('button', { name: 'Activer dans le registre' })
    await waitFor(() => expect(activate).toBeEnabled())
    fireEvent.click(activate)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmer le changement d’état' }))
    const recheck = await screen.findByRole('button', { name: 'Vérifier dans le registre' })
    expect(screen.getByText('L’état dans le registre diffère de l’état demandé.')).toBeVisible()
    expect(screen.getByText(/Le changement d’état reste à vérifier/)).toBeVisible()
    expect(activate).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Retirer le manifeste' })).toBeDisabled()
    const registryReads = () => api.get.mock.calls.filter(([url]) => url === '/admin/addons/').length
    const before = registryReads()
    observed = { ...profile, status: 'active', version: '2.0.0' }
    holdRead = true
    fireEvent.click(recheck)
    fireEvent.click(recheck)
    await waitFor(() => expect(recheck).toHaveAttribute('aria-busy', 'true'))
    expect(recheck).toBeDisabled()
    expect(registryReads()).toBe(before + 1)
    await act(async () => completeRead?.())
    expect(await screen.findByText('La version du manifeste dans le registre diffère de la version attendue.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Désactiver dans le registre' })).toBeDisabled()
    await waitFor(() => expect(recheck).toBeEnabled())

    holdRead = false
    unavailable = true
    fireEvent.click(recheck)
    expect(await screen.findByText('Impossible de relire le registre. Réessayez la vérification.')).toBeVisible()

    unavailable = false
    observed = { ...profile, status: 'active', package_sha256: 'c'.repeat(64) }
    fireEvent.click(recheck)
    expect(await screen.findByText('Le SHA-256 du paquet dans le registre diffère de la valeur attendue.')).toBeVisible()

    observed = null
    fireEvent.click(recheck)
    expect(await screen.findByText('Le manifeste attendu est absent du registre.')).toBeVisible()

    observed = { ...profile, status: 'active' }
    fireEvent.click(recheck)
    expect(await screen.findByText('Profil actif dans le registre.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    expect(registryReads()).toBe(before + 5)
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/addons/enable/addon_first', {})
  })

  it('retrouve une activation acceptée avant la fin de la première relecture dans la même session', async () => {
    signInForRecovery(41)
    const profile = { ...records[0], status: 'registered', version: '1.0.0' }
    let active = false
    let delayFirstRead = false
    let releaseFirstRead: (() => void) | undefined
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: { healthy: true, sbom_ready: true, orphan_entries: 0 } }
      if (delayFirstRead) {
        delayFirstRead = false
        await new Promise<void>((resolve) => { releaseFirstRead = resolve })
        return { data: { addons: [profile], mutations } }
      }
      return { data: { addons: [{ ...profile, status: active ? 'active' : 'registered' }], mutations } }
    })
    api.post.mockImplementationOnce(async () => {
      delayFirstRead = true
      return { data: { success: true, id: profile.id, status: 'active' } }
    })
    const first = await setup()
    const enable = screen.getByRole('button', { name: 'Activer dans le registre' })
    await waitFor(() => expect(enable).toBeEnabled())
    fireEvent.click(enable)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmer le changement d’état' }))
    await waitFor(() => expect(releaseFirstRead).toBeTypeOf('function'))
    const serialized = sessionStorage.getItem(pendingLifecycleKey)!
    expect(serialized).not.toContain(sessionStorage.getItem('auth_token')!)
    expect(JSON.parse(serialized).readbacks).toEqual([{
      addonId: profile.id, action: 'enable', version: profile.version, packageSha256: profile.package_sha256,
      createdAt: expect.any(Number), attempt: expect.any(String),
    }])
    first.unmount()

    signInForRecovery(42)
    const other = renderHub()
    await screen.findByText('Premier profil', { exact: true })
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    other.unmount()

    signInForRecovery(41)
    renderHub()
    const recheck = await screen.findByRole('button', { name: 'Vérifier dans le registre' })
    await waitFor(() => expect(recheck).toBeEnabled())
    active = true
    fireEvent.click(recheck)
    expect(await screen.findByText('Profil actif dans le registre.')).toBeVisible()
    expect(sessionStorage.getItem(pendingLifecycleKey)).toBeNull()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/addons/enable/addon_first', {})
    await act(async () => releaseFirstRead?.())
  })

  it('bloque un ZIP différent puis distingue une archive déjà admise', async () => {
    const digest = vi.fn()
      .mockResolvedValueOnce(new Uint8Array(32).fill(0xcc).buffer)
      .mockResolvedValueOnce(new Uint8Array(32).fill(0xaa).buffer)
    vi.stubGlobal('crypto', { subtle: { digest } })
    api.post.mockResolvedValueOnce({ data: { success: true, id: records[0].id, package_status: 'admitted', idempotent: true } })
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    const select = (name: string) => {
      const file = { name, size: 12, arrayBuffer: async () => new ArrayBuffer(12) }
      fireEvent.change(input, { target: { files: [file] } })
      return file
    }
    select('incompatible.zip')
    expect(await screen.findByText(/Le SHA-256 du ZIP diffère/)).toBeVisible()
    const admit = screen.getByRole('button', { name: 'Admettre en quarantaine' })
    expect(admit).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()

    const file = select('conforme.zip')
    expect(await screen.findByText('SHA-256 conforme au manifeste signé.')).toBeVisible()
    fireEvent.click(admit)
    expect(await screen.findByText(/un paquet est déjà admis/)).toBeVisible()
    expect(api.post).toHaveBeenCalledWith(
      '/admin/addons/package/addon_first', file, expect.objectContaining({ timeout: 30_000 }),
    )
  })

  it('covers ZIP feedback and diagnostic placeholders in all interface languages', () => {
    const english = i18n.getResourceBundle('en', 'translation').addonZip as Record<string, string>
    const keys = Object.keys(english).sort()
    expect(keys.filter(key => key.startsWith('reason_'))).toHaveLength(32)
    for (const [locale] of languages) {
      const messages = i18n.getResourceBundle(locale, 'translation').addonZip as Record<string, string>
      expect(Object.keys(messages).sort()).toEqual(keys)
      for (const key of keys) {
        expect(messages[key]?.trim()).toBeTruthy()
        expect(messages[key].match(/{{\w+}}/g)?.sort()).toEqual(english[key].match(/{{\w+}}/g)?.sort())
      }
    }
  })

  it('keeps the ZIP selected while the interface and server refusal change language', async () => {
    const { container } = await setup()
    const file = new File(['archive'], 'addon-test.zip', { type: 'application/zip' })
    fireEvent.change(container.querySelector('input[type=file][accept^=".zip"]')!, { target: { files: [file] } })
    expect(await screen.findByText('addon-test.zip')).toBeVisible()
    await act(() => i18n.changeLanguage('en'))
    expect(await screen.findByText('addon-test.zip')).toBeVisible()
    expect(screen.getByText('Local verification is unavailable. The server will check admission.')).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()

    api.post.mockRejectedValueOnce({ response: { status: 409, data: { package_reason: 'package_hash_mismatch' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Admit to quarantine' }))
    expect(await screen.findByText('Admission refused. The ZIP SHA-256 differs from the signed manifest.')).toBeVisible()
    await act(() => i18n.changeLanguage('ar'))
    expect(screen.getByText('رُفض القبول. تختلف بصمة SHA-256 لملف ZIP عن البيان الموقّع.')).toBeVisible()
    expect(screen.getByText('addon-test.zip')).toBeVisible()
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      '/admin/addons/package/addon_first', file,
      expect.objectContaining({ headers: { 'Content-Type': 'application/zip' } }),
    )
  })

  it('ignore le résultat d’un calcul SHA-256 pour un fichier remplacé', async () => {
    let finishFirst: (value: ArrayBuffer) => void = () => {}
    const digest = vi.fn()
      .mockReturnValueOnce(new Promise<ArrayBuffer>((resolve) => { finishFirst = resolve }))
      .mockResolvedValueOnce(new Uint8Array(32).fill(0xaa).buffer)
    vi.stubGlobal('crypto', { subtle: { digest } })
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    const select = (name: string) =>
      fireEvent.change(input, { target: { files: [{ name, size: 12, arrayBuffer: async () => new ArrayBuffer(12) }] } })
    select('ancien.zip')
    await waitFor(() => expect(digest).toHaveBeenCalledTimes(1))
    select('nouveau.zip')
    expect(await screen.findByText('SHA-256 conforme au manifeste signé.')).toBeVisible()
    await act(async () => finishFirst(new Uint8Array(32).fill(0xcc).buffer))
    expect(screen.queryByText(/Le SHA-256 du ZIP diffère/)).not.toBeInTheDocument()
    expect(screen.getByText(/nouveau\.zip/)).toBeVisible()
  })

  it('explique le motif d’admission renvoyé par Zig et relit le profil', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { package_reason: 'package_hash_mismatch' } } })
    const { container } = await setup()
    const registryReads = () => api.get.mock.calls.filter(([url]) => url === '/admin/addons/').length
    const before = registryReads()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    fireEvent.change(input, { target: { files: [new File(['archive'], 'autre.zip')] } })
    fireEvent.click(screen.getByRole('button', { name: 'Admettre en quarantaine' }))
    expect(await screen.findByText('Admission refusée. Le SHA-256 du ZIP diffère de celui du manifeste signé.')).toBeVisible()
    expect(registryReads()).toBeGreaterThan(before)
    expect(screen.getByText(/autre\.zip/)).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('ne confirme pas une admission avec une réponse HTTP de succès incomplète', async () => {
    api.post.mockResolvedValueOnce({ data: { success: true } })
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    fireEvent.change(input, { target: { files: [new File(['archive'], 'a-confirmer.zip')] } })
    fireEvent.click(screen.getByRole('button', { name: 'Admettre en quarantaine' }))
    expect(await screen.findByText(/Admission non confirmée/)).toBeVisible()
    expect(screen.queryByText('Package admis en quarantaine.')).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('vérifie l’empreinte en quarantaine après une réponse perdue et un rechargement', async () => {
    signInForRecovery(1)
    let reportHash = 'b'.repeat(64)
    api.get.mockImplementation(async (path: string) => {
      if (path === '/admin/addons/') return { data: { addons: records, mutations } }
      if (path === '/admin/addons/package_health/addon_first') {
        return { data: { success: true, id: records[0].id, package_status: 'admitted', archive_verified: true, contents_verified: true } }
      }
      if (path === '/admin/addons/package_report/addon_first') {
        return { data: { addon_id: records[0].id, package_sha256: reportHash, status: 'admitted' } }
      }
      return { data: {} }
    })
    api.post.mockImplementationOnce(async () => {
      const saved = JSON.parse(sessionStorage.getItem(pendingPackageKey) ?? '{}')
      expect(saved.attempts).toEqual([expect.objectContaining({ addonId: records[0].id, packageSha256: records[0].package_sha256 })])
      expect(JSON.stringify(saved)).not.toContain('recepisse-perdu.zip')
      expect(JSON.stringify(saved)).not.toContain(sessionStorage.getItem('auth_token'))
      throw new Error('Connection reset')
    })
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    fireEvent.change(input, { target: { files: [new File(['archive'], 'recepisse-perdu.zip')] } })
    const admit = screen.getByRole('button', { name: 'Admettre en quarantaine' })
    fireEvent.click(admit)

    const check = await screen.findByRole('button', { name: 'Vérifier la quarantaine' })
    await waitFor(() => expect(check).toBeEnabled())
    expect(admit).toBeDisabled()
    expect(screen.queryByText(/Le ZIP attendu est présent en quarantaine/)).not.toBeInTheDocument()

    cleanup()
    signInForRecovery(2)
    renderHub()
    await screen.findByText('Premier profil', { exact: true })
    expect(screen.queryByRole('button', { name: 'Vérifier la quarantaine' })).not.toBeInTheDocument()
    cleanup()

    signInForRecovery(1)
    reportHash = records[0].package_sha256.toUpperCase()
    renderHub()
    expect(screen.getByRole('tab', { name: 'Cycle de vie' })).toHaveAttribute('aria-selected', 'true')
    const recheck = await screen.findByRole('button', { name: 'Vérifier la quarantaine' })
    await waitFor(() => expect(recheck).toBeEnabled())
    fireEvent.click(recheck)
    expect(await screen.findByText(/Le ZIP attendu est présent en quarantaine/)).toBeVisible()
    expect(screen.queryByText(/recepisse-perdu\.zip/)).not.toBeInTheDocument()
    expect(sessionStorage.getItem(pendingPackageKey)).toBeNull()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('permet une nouvelle tentative si un audit frais confirme que le ZIP est absent', async () => {
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: records, mutations } : {
        success: true, id: records[0].id, package_status: 'missing', package_reason: 'package_not_uploaded',
      },
    }))
    api.post.mockRejectedValueOnce({ response: { status: 502 } })
    const { container } = await setup()
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".zip"]')!
    fireEvent.change(input, { target: { files: [new File(['archive'], 'retenter.zip')] } })
    const admit = screen.getByRole('button', { name: 'Admettre en quarantaine' })
    fireEvent.click(admit)

    expect(await screen.findByText(/Admission non confirmée/)).toBeVisible()
    await waitFor(() => expect(admit).toBeEnabled())
    expect(screen.getByText(/retenter\.zip/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Vérifier la quarantaine' })).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('retire uniquement le manifeste confirmé puis relit la liste', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'disabled' }, records[1]], mutations } })
    api.removeAddonManifest.mockImplementationOnce(async () => {
      api.get.mockResolvedValueOnce({ data: { addons: [records[1]], mutations } })
      return { success: true, status: 'addon_uninstalled', id: records[0].id }
    })
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    expect(dialog.getByText(/Le ZIP, le rapport d’admission/)).toBeVisible()
    const confirm = dialog.getByRole('button', { name: 'Confirmer le retrait' })
    const input = dialog.getByRole('textbox', { name: 'Identifiant du manifeste' })
    fireEvent.change(input, { target: { value: records[1].id } })
    expect(confirm).toBeDisabled()
    expect(api.removeAddonManifest).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: records[0].id } })
    fireEvent.click(confirm)
    expect(await screen.findByText(/Manifeste addon_first retiré du registre/)).toBeVisible()
    expect(api.removeAddonManifest).toHaveBeenCalledExactlyOnceWith(records[0].id)
    expect(screen.getByRole('button', { name: /Second profil/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Premier profil/ })).not.toBeInTheDocument()
  })

  it('efface la vérification en attente si le serveur refuse explicitement le retrait', async () => {
    signInForRecovery(41)
    const profile = { ...records[0], status: 'disabled', version: '1.0.0' }
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: [profile], mutations } : {},
    }))
    api.removeAddonManifest.mockRejectedValueOnce({ response: { status: 409 } })
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: profile.id } })
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer le retrait' }))
    expect(await screen.findByText(i18n.t('addonRegistration.lifecycle_removalRejected', { id: profile.id }))).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    expect(sessionStorage.getItem(pendingLifecycleKey)).toBeNull()
    expect(api.removeAddonManifest).toHaveBeenCalledExactlyOnceWith(profile.id)
  })

  it('retrouve un retrait après rechargement avant la réponse du serveur', async () => {
    signInForRecovery(41)
    const profile = { ...records[0], status: 'disabled', version: '1.0.0' }
    let present = true
    let dropResponse: (() => void) | undefined
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: present ? [profile] : [], mutations } : {},
    }))
    api.removeAddonManifest.mockImplementationOnce(() => new Promise((_resolve, reject) => {
      dropResponse = () => reject(new Error('The connection closed without a response'))
    }))
    const first = await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: profile.id } })
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer le retrait' }))
    await waitFor(() => expect(dropResponse).toBeTypeOf('function'))
    expect(JSON.parse(sessionStorage.getItem(pendingLifecycleKey)!).readbacks[0]).toMatchObject({
      addonId: profile.id, action: 'remove',
    })
    first.unmount()

    renderHub()
    expect(await screen.findByText(/Le retrait de addon_first reste à vérifier/)).toBeVisible()
    const recheck = screen.getByRole('button', { name: 'Vérifier dans le registre' })
    await waitFor(() => expect(recheck).toBeEnabled())
    present = false
    fireEvent.click(recheck)
    expect(await screen.findByText(/Manifeste addon_first retiré du registre/)).toBeVisible()
    expect(sessionStorage.getItem(pendingLifecycleKey)).toBeNull()
    await act(async () => dropResponse?.())
    expect(api.removeAddonManifest).toHaveBeenCalledExactlyOnceWith(profile.id)
  })

  it('interdit le retrait d’un profil actif', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'active' }], mutations } })
    await setup()
    expect(screen.getByRole('button', { name: 'Retirer le manifeste' })).toBeDisabled()
    expect(api.removeAddonManifest).not.toHaveBeenCalled()
  })

  it('distingue un retrait accepté et un manifeste encore présent après relecture', async () => {
    const profile = { ...records[0], status: 'disabled', version: '1.0.0' }
    let present = true
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: present ? [profile, records[1]] : [records[1]], mutations } : {},
    }))
    api.removeAddonManifest.mockResolvedValueOnce({ success: true, status: 'addon_uninstalled', id: profile.id })
    await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: profile.id } })
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer le retrait' }))
    expect(await screen.findByText(/Le retrait de addon_first reste à vérifier/)).toBeVisible()
    expect(screen.getByText('Le manifeste apparaît toujours dans le registre.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Retirer le manifeste' })).toBeDisabled()
    expect(screen.queryByText(/Manifeste addon_first retiré du registre/)).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Cycle de vie' })).toHaveAttribute('aria-selected', 'true')

    const readsBefore = api.get.mock.calls.filter(([url]) => url === '/admin/addons/').length
    present = false
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier dans le registre' }))
    expect(await screen.findByText(/Manifeste addon_first retiré du registre/)).toBeVisible()
    expect(api.get.mock.calls.filter(([url]) => url === '/admin/addons/')).toHaveLength(readsBefore + 1)
    expect(api.removeAddonManifest).toHaveBeenCalledExactlyOnceWith(profile.id)
  })

  it('permet d’écarter un retrait retrouvé et ignore ensuite les traces expirées', async () => {
    signInForRecovery(41)
    const profile = { ...records[0], status: 'disabled', version: '1.0.0' }
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/' ? { addons: [profile], mutations } : {},
    }))
    api.removeAddonManifest.mockResolvedValueOnce({ success: true, status: 'addon_uninstalled', id: profile.id })
    const first = await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: profile.id } })
    fireEvent.click(dialog.getByRole('button', { name: 'Confirmer le retrait' }))
    await screen.findByText(/Le retrait de addon_first reste à vérifier/)
    const saved = JSON.parse(sessionStorage.getItem(pendingLifecycleKey)!)
    expect(saved.readbacks).toEqual([{
      addonId: profile.id, action: 'remove', createdAt: expect.any(Number), attempt: expect.any(String),
    }])
    first.unmount()

    const restored = renderHub()
    const message = await screen.findByText(/Le retrait de addon_first reste à vérifier/)
    const alert = within(message.closest('[role=alert]') as HTMLElement)
    fireEvent.click(alert.getByRole('button', { name: 'Fermer cette alerte' }))
    expect(sessionStorage.getItem(pendingLifecycleKey)).toBeNull()
    restored.unmount()

    saved.readbacks[0].createdAt = Date.now() - 30 * 60 * 1000
    sessionStorage.setItem(pendingLifecycleKey, JSON.stringify(saved))
    renderHub()
    await screen.findByText('Premier profil', { exact: true })
    expect(screen.queryByRole('button', { name: 'Vérifier dans le registre' })).not.toBeInTheDocument()
    expect(api.removeAddonManifest).toHaveBeenCalledExactlyOnceWith(profile.id)
  })

  it('bloque une confirmation ouverte si le manifeste a changé entre-temps', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: [{ ...records[0], status: 'disabled' }], mutations } })
    const { client } = await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le manifeste' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Retirer le manifeste du registre' }))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: records[0].id } })
    const confirm = dialog.getByRole('button', { name: 'Confirmer le retrait' })
    expect(confirm).toBeEnabled()
    await act(async () => {
      client.setQueryData(registry, {
        source: 'server', records: [{ ...records[0], status: 'disabled', package_sha256: 'e'.repeat(64) }], mutations,
      })
    })
    expect(await dialog.findByText(/son SHA-256 a changé/)).toBeVisible()
    expect(confirm).toBeDisabled()
    expect(api.removeAddonManifest).not.toHaveBeenCalled()
  })

  it('rattache le ZIP déjà vérifié sur disque sans le téléverser à nouveau', async () => {
    let packageStatus = 'missing'
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/'
        ? { addons: [{ ...records[0], status: 'registered', package_status: packageStatus }], mutations }
        : path.startsWith('/admin/addons/package_health/')
          ? { id: records[0].id, healthy: true, package_status: 'admitted', archive_verified: true, contents_verified: true,
                sbom_ready: true, orphan_entries: 0 }
          : {},
    }))
    api.post.mockImplementationOnce(async () => {
      packageStatus = 'admitted'
      return { data: { success: true, id: records[0].id, signature_reason: 'verified',
        package_reason: 'artifacts_verified', activation_ready: true, auto_disabled: false } }
    })
    await setup()
    const recover = await screen.findByRole('button', { name: 'Rattacher le paquet conservé' })
    expect(screen.getByText(/Un ZIP conforme est déjà présent/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Activer dans le registre' })).toBeDisabled()
    fireEvent.click(recover)
    expect(await screen.findByText(/Les contrôles préalables à l’activation sont satisfaits/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Activer dans le registre' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Rattacher le paquet conservé' })).not.toBeInTheDocument()
    expect(api.post.mock.calls).toEqual([['/admin/addons/verify/addon_first', {}]])
  })

  it('refuse de télécharger une sauvegarde correspondant à un autre SHA-256', async () => {
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/'
        ? { addons: [{ ...records[0], version: '1.0.0' }], mutations: { ...mutations, package_backup: true } }
        : path.startsWith('/admin/addons/package_health/')
          ? { id: records[0].id, healthy: true, package_status: 'admitted', archive_verified: true, contents_verified: true }
          : { success: true, backup_format: 'uo-addon-backup-v1', id: records[0].id, version: '1.0.0',
                package_sha256: 'e'.repeat(64), manifest_json: '{}', archive_base64: 'abcd' },
    }))
    await setup()
    const backup = screen.getByRole('button', { name: 'Télécharger la sauvegarde Add-on' })
    await waitFor(() => expect(backup).toBeEnabled())
    fireEvent.click(backup)
    expect(await screen.findByText(/Sauvegarde indisponible/)).toBeVisible()
    expect(api.get).toHaveBeenCalledWith('/admin/addons/package_backup/addon_first', { timeout: 30_000 })
    expect(api.post).not.toHaveBeenCalled()
  })


  it('vérifie les octets du ZIP avant de confirmer la restauration', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: records, mutations: { ...mutations, package_restore: true } } })
    renderHub()
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurer une sauvegarde Add-on' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Restaurer une sauvegarde Add-on' }))
    const confirm = dialog.getByRole('button', { name: 'Confirmer la restauration' })
    const input = dialog.getByLabelText('Fichier de sauvegarde Add-on')
    const manifest = { id: 'addon_archive', version: '1.0.0', package_sha256: 'fcab7fcc2b4cffd9bb45003bfc2e468a04ef6f77ca8200a7341f027631584d25' }
    const offer = (archive_base64: string) => {
      const content = JSON.stringify({ ...manifest, success: true, backup_format: 'uo-addon-backup-v1',
        manifest_json: JSON.stringify(manifest), archive_base64 })
      const file = { name: 'archive.addon-backup.json', size: content.length, text: async () => content }
      fireEvent.change(input, { target: { files: [file] } })
    }

    offer('UEs=')
    expect(confirm).toBeDisabled()
    expect(await dialog.findByText('Le SHA-256 du ZIP correspond au manifeste.')).toBeVisible()
    expect(confirm).toBeEnabled()

    offer('UEw=')
    expect(confirm).toBeDisabled()
    expect(await dialog.findByText(/Le SHA-256 du ZIP de la sauvegarde diffère/)).toBeVisible()
    expect(dialog.queryByText('Le SHA-256 du ZIP correspond au manifeste.')).not.toBeInTheDocument()
    fireEvent.click(confirm)
    expect(api.post).not.toHaveBeenCalled()

    offer('!pas-de-base64!')
    expect(await dialog.findByText('Impossible de décoder le ZIP de cette sauvegarde.')).toBeVisible()
    expect(confirm).toBeDisabled()

    offer('UEs=')
    await waitFor(() => expect(confirm).toBeEnabled())
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { reason: 'backup_signature_untrusted' } } })
    fireEvent.click(confirm)
    const frenchError = 'La signature de la sauvegarde ne correspond pas à un éditeur de confiance.'
    expect(await dialog.findByText(frenchError)).toBeVisible()

    await act(() => i18n.changeLanguage('ar'))
    expect(dialog.getByText(i18n.t('addonRegistration.restoreSignatureUntrusted'))).toBeVisible()
    expect(dialog.queryByText(frenchError)).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  function backupForSelection(id: string) {
    const manifest = { id, version: '1.0.0', package_sha256: 'fcab7fcc2b4cffd9bb45003bfc2e468a04ef6f77ca8200a7341f027631584d25' }
    const content = JSON.stringify({ ...manifest, success: true, backup_format: 'uo-addon-backup-v1',
      manifest_json: JSON.stringify(manifest), archive_base64: 'UEs=' })
    return { content, file: { name: id + '.addon-backup.json', size: content.length, text: async () => content } }
  }

  it.each([
    { before: 'absent', readback: 'verified', statusCode: undefined, recovered: true },
    { before: 'previous', readback: 'verified', statusCode: 502, recovered: true },
    { before: 'same', readback: 'verified', statusCode: 502, recovered: false },
    { before: 'absent', readback: 'different hash', statusCode: 502, recovered: false },
    { before: 'absent', readback: 'unsigned', statusCode: 502, recovered: false },
    { before: 'absent', readback: 'offline', statusCode: 502, recovered: false },
  ])('relit la restauration après une réponse incertaine ($before, $readback)', async ({
    before, readback, statusCode, recovered,
  }) => {
    const id = 'addon_backup_readback'
    const backup = backupForSelection(id)
    const { package_sha256 } = JSON.parse(backup.content)
    const restored = {
      ...records[0], id, name: 'Restauration de recette', version: '1.0.0', package_sha256,
      status: before === 'absent' ? 'registered' : 'disabled', package_status: 'admitted', signature_status: 'verified',
    }
    const beforeRecords = before === 'absent' ? [] : before === 'same' ? [restored]
      : [{ ...restored, version: '2.0.0', package_sha256: 'e'.repeat(64) }]
    const after = readback === 'different hash' ? { ...restored, package_sha256: 'f'.repeat(64) }
      : readback === 'unsigned' ? { ...restored, signature_status: 'pending' } : restored
    const capabilities = { ...mutations, package_restore: true }
    let posted = false
    api.get.mockImplementation(async (path: string) => {
      if (path !== '/admin/addons/') return { data: {} }
      if (posted && readback === 'offline') throw { response: { status: 503 } }
      return { data: { addons: posted ? [after] : beforeRecords, mutations: capabilities } }
    })
    api.post.mockImplementationOnce(async () => {
      posted = true
      throw statusCode ? { response: { status: statusCode } } : new Error('Connection interrupted')
    })
    renderHub()
    const title = 'Restaurer une sauvegarde Add-on'
    fireEvent.click(await screen.findByRole('button', { name: title }))
    const dialog = within(screen.getByRole('dialog', { name: title }))
    const confirm = dialog.getByRole('button', { name: 'Confirmer la restauration' })
    fireEvent.change(dialog.getByLabelText('Fichier de sauvegarde Add-on'), { target: { files: [backup.file] } })
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.click(confirm)

    if (recovered) {
      await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).not.toBeInTheDocument())
    } else {
      expect(await dialog.findByText(i18n.t('addonRegistration.restoreUnconfirmed'))).toBeVisible()
      expect(confirm).toBeDisabled()
      fireEvent.click(confirm)
    }
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0][0]).toBe('/admin/addons/package_restore/' + id)
    expect(api.get.mock.calls.filter(([path]) => path === '/admin/addons/')).toHaveLength(2)
  })

  it.each(['valid', 'invalid'])('conserve le dernier fichier si la lecture précédente finit ensuite (%s)', async (outcome) => {
    api.get.mockResolvedValueOnce({ data: { addons: records, mutations: { ...mutations, package_restore: true } } })
    renderHub()
    const title = 'Restaurer une sauvegarde Add-on'
    fireEvent.click(await screen.findByRole('button', { name: title }))
    const dialog = within(screen.getByRole('dialog', { name: title }))
    const input = dialog.getByLabelText('Fichier de sauvegarde Add-on')
    const confirm = dialog.getByRole('button', { name: 'Confirmer la restauration' })
    const first = backupForSelection('addon_first_backup')
    const latest = backupForSelection('addon_latest_backup')
    let finishFirst!: (content: string) => void
    const firstRead = new Promise<string>(resolve => { finishFirst = resolve })

    fireEvent.change(input, { target: { files: [{ ...first.file, text: () => firstRead }] } })
    expect(confirm).toBeDisabled()
    expect(input).toBeEnabled()
    fireEvent.change(input, { target: { files: [latest.file] } })
    expect(await dialog.findByText(latest.file.name)).toBeVisible()
    expect(confirm).toBeEnabled()

    await act(async () => finishFirst(outcome === 'valid' ? first.content : '{'))
    expect(dialog.getByText(latest.file.name)).toBeVisible()
    expect(dialog.queryByText(first.file.name)).not.toBeInTheDocument()
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
    expect(confirm).toBeEnabled()

    let finishRestore!: () => void
    api.post.mockImplementationOnce(() => new Promise((_resolve, reject) => {
      finishRestore = () => reject({ response: { status: 409, data: { reason: 'backup_signature_untrusted' } } })
    }))
    fireEvent.click(confirm)
    await waitFor(() => expect(input).toBeDisabled())
    expect(dialog.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0][0]).toBe('/admin/addons/package_restore/addon_latest_backup')
    await act(async () => finishRestore())
  })

  it('oublie une lecture annulée sans débloquer la confirmation lors de la lecture suivante', async () => {
    api.get.mockResolvedValueOnce({ data: { addons: records, mutations: { ...mutations, package_restore: true } } })
    renderHub()
    const title = 'Restaurer une sauvegarde Add-on'
    const open = await screen.findByRole('button', { name: title })
    const currentDialog = () => within(screen.getByRole('dialog', { name: title }))
    const first = backupForSelection('addon_cancelled_backup')
    const next = backupForSelection('addon_next_backup')
    let finishFirst!: (content: string) => void
    let finishNext!: (content: string) => void
    const firstRead = new Promise<string>(resolve => { finishFirst = resolve })
    const nextRead = new Promise<string>(resolve => { finishNext = resolve })

    fireEvent.click(open)
    fireEvent.change(currentDialog().getByLabelText('Fichier de sauvegarde Add-on'),
      { target: { files: [{ ...first.file, text: () => firstRead }] } })
    fireEvent.click(currentDialog().getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('dialog', { name: title })).not.toBeInTheDocument()

    fireEvent.click(open)
    const dialog = currentDialog()
    const confirm = dialog.getByRole('button', { name: 'Confirmer la restauration' })
    fireEvent.change(dialog.getByLabelText('Fichier de sauvegarde Add-on'),
      { target: { files: [{ ...next.file, text: () => nextRead }] } })
    await act(async () => finishFirst(first.content))
    expect(dialog.queryByText(first.file.name)).not.toBeInTheDocument()
    expect(dialog.getByRole('progressbar')).toBeVisible()
    expect(confirm).toBeDisabled()
    await act(async () => finishNext(next.content))
    expect(dialog.getByText(next.file.name)).toBeVisible()
    expect(confirm).toBeEnabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('bloque la restauration si la version inscrite change après le choix du fichier', async () => {
    const activeRecord = { ...records[0], status: 'active', version: '2.0.0' }
    const capabilities = { ...mutations, package_restore: true }
    api.get.mockResolvedValueOnce({ data: { addons: [activeRecord], mutations: capabilities } })
    const { client } = await setup()
    fireEvent.click(screen.getByRole('button', { name: 'Restaurer une sauvegarde Add-on' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Restaurer une sauvegarde Add-on' }))
    const confirm = dialog.getByRole('button', { name: 'Confirmer la restauration' })
    const previous = { id: records[0].id, version: '1.0.0', package_sha256: 'fcab7fcc2b4cffd9bb45003bfc2e468a04ef6f77ca8200a7341f027631584d25' }
    const content = JSON.stringify({ ...previous, success: true, backup_format: 'uo-addon-backup-v1',
      manifest_json: JSON.stringify(previous), archive_base64: 'UEs=' })
    const file = { name: 'ancien.addon-backup.json', size: content.length, text: async () => content }
    fireEvent.change(dialog.getByLabelText('Fichier de sauvegarde Add-on'), { target: { files: [file] } })
    const currentVersion = await dialog.findByText('Version actuellement inscrite')
    expect(within(currentVersion).getByText('2.0.0')).toHaveAttribute('dir', 'ltr')
    expect(within(dialog.getByText('SHA-256 de la sauvegarde')).getByText(previous.package_sha256)).toHaveAttribute('dir', 'ltr')
    expect(within(dialog.getByText('SHA-256 du paquet inscrit')).getByText(activeRecord.package_sha256)).toHaveAttribute('dir', 'ltr')
    expect(dialog.getByText(file.name)).toHaveAttribute('dir', 'auto')
    expect(confirm).toBeDisabled()
    expect(dialog.getByText('Désactivez l’add-on avant de le remplacer.')).toBeVisible()

    await act(async () => {
      client.setQueryData(registry, {
        source: 'server', records: [{ ...activeRecord, status: 'disabled', version: '3.0.0' }], mutations: capabilities,
      })
    })
    expect(await dialog.findByText('Le registre a changé. Choisissez à nouveau le fichier.')).toBeVisible()
    expect(confirm).toBeDisabled()

    await act(() => i18n.changeLanguage('ar'))
    expect(screen.getByRole('dialog', { name: i18n.t('addonRegistration.restoreTitle') })).toBeVisible()
    expect(dialog.getByText(i18n.t('addonRegistration.restoreRegistryChanged'))).toBeVisible()
    expect(dialog.getByRole('button', { name: i18n.t('addonRegistration.restoreConfirm') })).toBeDisabled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('affiche les versions précédentes sans proposer le téléchargement d’une archive absente', async () => {
    const historyPath = '/admin/addons/package_history/addon_first'
    const historyKey = '1'.repeat(64)
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/'
        ? { addons: records, mutations: { ...mutations, package_history: true } }
        : path === historyPath
          ? {
              success: true, id: records[0].id, available_archives: 1, listed_archive_bytes: 314, versions: [
                { version: '1.1.0', package_sha256: 'b'.repeat(64), timestamp_ms: 1796124300000, collision_index: 0, history_key: historyKey, archive_available: true, archive_size_bytes: 314 },
                { version: '1.0.0', package_sha256: 'c'.repeat(64), timestamp_ms: 1796124200000, collision_index: 0, archive_available: false, archive_size_bytes: null },
              ],
            }
          : {},
    }))
    await setup()
    expect(api.get).not.toHaveBeenCalledWith(historyPath)
    fireEvent.click(screen.getByRole('button', { name: 'Versions précédentes' }))
    const download = await screen.findByRole('button', { name: 'Télécharger la version 1.1.0' })
    expect(download).toBeEnabled()
    expect(screen.getByText('ZIP disponibles 1/2')).toBeVisible()
    expect(screen.getByText('Taille des ZIP affichés 314 octets')).toBeVisible()
    expect(screen.getByText('Taille du ZIP 314 octets')).toBeVisible()
    expect(screen.getByText('Version 1.0.0')).toBeVisible()
    expect(screen.getByText('Archive indisponible')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Télécharger la version 1.0.0' })).not.toBeInTheDocument()
    fireEvent.click(download)
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(
      `/admin/addons/package_history_backup/addon_first?key=${historyKey}`, { timeout: 30_000 },
    ))
    expect(await screen.findByText('Le serveur n’a pas pu vérifier l’archive de cette version.')).toBeVisible()
  })

  it('mesure la quarantaine à la demande et montre les emplacements sans référence', async () => {
    const storagePath = '/admin/addons/package_storage/addon_first'
    const orphanSlot = `restore_${'1'.repeat(32)}`
    api.get.mockImplementation(async (path: string) => ({
      data: path === '/admin/addons/'
        ? { addons: records, mutations: { ...mutations, package_storage: true } }
        : path === storagePath
          ? {
              success: true, id: records[0].id, storage: {
                zip_bytes: 314, extracted_bytes: 120, other_bytes: 9, unreferenced_bytes: 9, skipped_entries: 0,
                locations: [
                  { slot: null, has_reference: true, files_bytes: 434, unreferenced_entries: 0, unreferenced_bytes: 0 },
                  { slot: orphanSlot, has_reference: false, files_bytes: 9, unreferenced_entries: 1, unreferenced_bytes: 9 },
                ],
              },
            }
          : {},
    }))
    await setup()
    expect(api.get).not.toHaveBeenCalledWith(storagePath)
    fireEvent.click(screen.getByRole('button', { name: 'Occupation de la quarantaine' }))
    expect(await screen.findByText('Total des fichiers 443 octets')).toBeVisible()
    expect(screen.getByText('Fichiers extraits 120 octets')).toBeVisible()
    expect(screen.getByText('Sans référence reconnue 9 octets')).toBeVisible()
    expect(screen.getByText(orphanSlot)).toBeVisible()
    expect(screen.getByText('Dossier sans manifeste associé · 9 octets')).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('rend l’inventaire global accessible avec un registre vide', async () => {
    const path = '/admin/addons/quarantine_overview'
    api.get.mockImplementation(async (route: string) => ({
      data: route === '/admin/addons/'
        ? { addons: [], mutations: { ...mutations, quarantine_overview: true } }
        : route === path
          ? {
              success: true, storage: {
                registered_bytes: 0, outside_registry_bytes: 19, unassigned_bytes: 17,
                skipped_entries: 0, flagged_locations: 2, locations: [
                  { kind: 'outside_registry', name: 'addon_ancien', slot: null, bytes: 19 },
                  { kind: 'unassigned', name: 'reste.tmp', slot: '.restored', bytes: 17 },
                ],
              },
            }
          : {},
    }))
    renderHub()
    const inventory = await screen.findByRole('button', { name: 'Occupation globale de la quarantaine' })
    expect(api.get).not.toHaveBeenCalledWith(path)
    fireEvent.click(inventory)
    expect(await screen.findByText('Total de la quarantaine 36 octets')).toBeVisible()
    expect(screen.getByText('Add-ons inscrits 0 octet')).toBeVisible()
    expect(screen.getByText('addon_ancien')).toBeVisible()
    expect(screen.getByText('.restored/reste.tmp')).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('donne accès une seule fois à l’historique d’un add-on retiré présent à plusieurs emplacements', async () => {
    const addonId = 'addon_retire'
    const historyPath = `/admin/addons/package_history/${addonId}`
    const key = '2'.repeat(64)
    api.get.mockImplementation(async (route: string) => ({
      data: route === '/admin/addons/'
        ? { addons: [], mutations: { ...mutations, quarantine_overview: true, package_history: true } }
        : route === '/admin/addons/quarantine_overview'
          ? {
              success: true, storage: {
                registered_bytes: 0, outside_registry_bytes: 626, unassigned_bytes: 17,
                skipped_entries: 0, flagged_locations: 3, locations: [
                  { kind: 'outside_registry', name: addonId, slot: null, bytes: 314 },
                  { kind: 'outside_registry', name: addonId, slot: `restore_${'1'.repeat(32)}`, bytes: 312 },
                  { kind: 'unassigned', name: 'reste.tmp', slot: null, bytes: 17 },
                ],
              },
            }
          : route === historyPath
            ? {
                success: true, id: addonId, versions: [{
                  version: '1.0.0', package_sha256: 'a'.repeat(64), timestamp_ms: 1796124200000, collision_index: 0,
                  history_key: key, archive_available: true, archive_size_bytes: 314,
                }],
              }
            : {},
    }))
    renderHub()
    fireEvent.click(await screen.findByRole('button', { name: 'Occupation globale de la quarantaine' }))
    const history = await screen.findByRole('button', { name: `Sauvegardes de ${addonId}` })
    expect(api.get).not.toHaveBeenCalledWith(historyPath)
    expect(screen.getAllByRole('button', { name: /^Sauvegardes de / })).toHaveLength(1)
    fireEvent.click(history)
    fireEvent.click(await screen.findByRole('button', { name: 'Télécharger la version 1.0.0' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(
      `/admin/addons/package_history_backup/${addonId}?key=${key}`, { timeout: 30_000 },
    ))
    expect(api.post).not.toHaveBeenCalled()
  })
})
