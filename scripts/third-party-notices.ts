import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

export const NOTICE_INDEX = 'THIRD-PARTY-NOTICES.json'
const NOTICE_TEXT = 'THIRD-PARTY-NOTICES.txt'

type License = { name: string; version: string; identifier?: string; text?: string }

function packageNotice(entry: License): string {
  if (entry.text?.trim()) return entry.text
  if (entry.name === '@mui/x-virtualizer' && entry.version === '0.2.13' && entry.identifier === 'MIT') {
    // MUI restored the omitted notice in mui/mui-x#22164.
    return readFileSync(new URL('./license-overrides/mui-x-virtualizer-0.2.13.LICENSE.txt', import.meta.url), 'utf8')
  }
  throw new Error(`Missing notice for bundled dependency ${entry.name}@${entry.version}`)
}

export function thirdPartyNotices(): Plugin {
  return {
    name: 'odycer-third-party-notices',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const index = bundle[NOTICE_INDEX]
        if (index?.type !== 'asset') throw new Error('Vite did not generate the WebAdmin license inventory')
        const inventory: License[] = JSON.parse(Buffer.from(index.source).toString('utf8'))
        const packageRoots = new Set<string>()
        for (const artifact of Object.values(bundle)) {
          if (artifact.type !== 'chunk') continue
          for (const [module, details] of Object.entries(artifact.modules)) {
            if (details.renderedLength === 0) continue
            const path = module.replace(/^\0/, '').replaceAll('\\', '/').split('?')[0]
            const boundary = path.lastIndexOf('/node_modules/')
            if (boundary < 0) continue
            const start = boundary + '/node_modules/'.length
            const name = path.slice(start).match(/^(?:@[^/]+\/)?[^/]+/)?.[0]
            if (name) packageRoots.add(path.slice(0, start) + name)
          }
        }
        const rendered = new Set([...packageRoots].map(directory => {
          const { name, version } = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'))
          return `${name}@${version}`
        }))
        const entries = inventory.filter(({ name, version }) => rendered.has(`${name}@${version}`))
        if (!rendered.size || entries.length !== rendered.size) {
          throw new Error('Vite license inventory does not cover all emitted WebAdmin dependencies')
        }

        const sections = ['Ultimate Odycer WebAdmin - Third-party notices']
        const packages = entries.map(({ name, version, identifier, text }) => {
          const section = `${name} ${version}`
          const notice = packageNotice({ name, version, identifier, text })
          sections.push(`--- ${section} ---\n${notice}`)
          return { name, version, license: identifier, section, text_sha256: sha256(notice) }
        })

        const viteManifest = createRequire(import.meta.url).resolve('vite/package.json')
        const { version } = JSON.parse(readFileSync(viteManifest, 'utf8'))
        const helpers = readFileSync(join(dirname(viteManifest), 'LICENSE.md'), 'utf8')
        const section = `Vite ${version} generated runtime helpers`
        sections.push(`--- ${section} ---\n${helpers}`)
        const source = sections.join('\n\n') + '\n'
        index.source = JSON.stringify({
          notice_file: NOTICE_TEXT,
          notices_sha256: sha256(source),
          packages,
          generated_runtime_helpers: { version, section, text_sha256: sha256(helpers) },
        }, null, 2) + '\n'
        this.emitFile({ type: 'asset', fileName: NOTICE_TEXT, source })
      },
    },
  }
}

function sha256(text: string) {
  return createHash('sha256').update(text).digest('hex')
}
