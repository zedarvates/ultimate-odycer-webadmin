import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const versionPattern = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateAddonCatalog(catalog) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.addons)) {
    throw new Error('Format du catalogue inconnu.')
  }
  const ids = new Set()
  for (const entry of catalog.addons) {
    const { id, name, version, publishedAt, thumbnail, stage, summary } = entry ?? {}
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim()
      || typeof version !== 'string' || !versionPattern.test(version)
      || !validDate(publishedAt) || !['preview', 'stable'].includes(stage)
      || typeof summary !== 'string' || !summary.trim()
      || thumbnail !== `thumbnails/${id}-${version}.png`) {
      throw new Error('Entrée de catalogue invalide ou identifiant en double.')
    }
    ids.add(id)
  }
}

export function readCatalogThumbnail(directory, thumbnail) {
  const image = readFileSync(join(directory, thumbnail))
  if (image.length > 1024 * 1024 || !image.subarray(0, 8).equals(pngSignature)) {
    throw new Error(`Vignette invalide : ${thumbnail}.`)
  }
  return image
}

export function projectPublicAddonCatalog(catalog) {
  validateAddonCatalog(catalog)
  const addons = catalog.addons.map(entry => {
    if (entry.visibility !== 'public') {
      throw new Error(`Diffusion publique non déclarée pour l’add-on « ${entry.id} ».`)
    }
    const { id, name, version, publishedAt, thumbnail, stage, summary, visibility } = entry
    return { id, name, version, publishedAt, thumbnail, stage, summary, visibility }
  })
  return { schemaVersion: 1, addons }
}

function checkPublicSnapshot(directory) {
  const snapshot = JSON.parse(readFileSync(join(directory, 'index.json'), 'utf8'))
  if (!isDeepStrictEqual(snapshot, projectPublicAddonCatalog(snapshot))) {
    throw new Error('L’instantané public contient des champs non destinés à la diffusion. Réimportez le catalogue public.')
  }

  const expected = new Set(snapshot.addons.map(entry => entry.thumbnail))
  let images
  try {
    const thumbnails = join(directory, 'thumbnails')
    if (!lstatSync(thumbnails).isDirectory()) throw new Error('Dossier de vignettes publiques invalide.')
    images = readdirSync(thumbnails, { withFileTypes: true })
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    images = []
  }
  for (const image of images) {
    if (!/\.png$/i.test(image.name)) continue
    const thumbnail = `thumbnails/${image.name}`
    if (!image.isFile() || !expected.delete(thumbnail)) {
      throw new Error(`Vignette hors du catalogue public : ${image.name}.`)
    }
    readCatalogThumbnail(directory, thumbnail)
  }
  if (expected.size > 0) {
    throw new Error(`Vignette manquante dans le catalogue public : ${[...expected].join(', ')}.`)
  }
}

export function publicAddonCatalog(projectRoot) {
  return {
    name: 'public-addon-catalog',
    apply: 'build',
    buildStart() {
      checkPublicSnapshot(join(projectRoot, 'src/components/assistance/addon-catalog-public'))
    },
  }
}
