import { parseContentJson, stringifyContentJson, type ContentJson } from '../../lib/contentJson'
export interface ContentChange { path: string; before_json: string | null; after_json: string | null }
export function contentChanges(before: string | null, after: string): ContentChange[] {
  const result: ContentChange[] = []
  const render = (v: ContentJson | undefined) => v === undefined ? null : stringifyContentJson(v)
  const object = (v: ContentJson | undefined) => v !== null && typeof v === 'object' && v.kind === 'object' ? v : null
  function compare(x: ContentJson | undefined, y: ContentJson | undefined, path: string) {
    if (render(x) === render(y)) return
    const a = object(x), b = object(y)
    if (a && b) {
      const first = new Map(a.entries), next = new Map(b.entries)
      for (const key of new Set([...first.keys(), ...next.keys()])) compare(first.get(key), next.get(key), path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'))
    } else result.push({ path: path || '/', before_json: render(x), after_json: render(y) })
  }
  compare(before === null ? undefined : parseContentJson(before), parseContentJson(after), '')
  return result
}
