export type ContentJson = null | boolean | string
  | { kind: 'number'; raw: string }
  | { kind: 'array'; items: ContentJson[] }
  | { kind: 'object'; entries: [string, ContentJson][] }

const maxBytes = 65536
const maxDepth = 64
const numeric = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/
const bytes = (text: string) => new TextEncoder().encode(text).length
function invalid(): never { throw new Error('Document JSON invalide ou trop volumineux') }
function unicode(text: string): void {
  for (let i = 0; i < text.length; ++i) {
    const c = text.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const low = text.charCodeAt(++i)
      if (!(low >= 0xdc00 && low <= 0xdfff)) invalid()
    } else if (c >= 0xdc00 && c <= 0xdfff) invalid()
  }
}

/** Numbers remain validated JSON lexemes, including in unknown nested fields. */
export function parseContentJson(raw: string): ContentJson {
  if (bytes(raw) > maxBytes) invalid()
  let position = 0
  const space = () => { while (position < raw.length && ' \t\r\n'.includes(raw[position])) ++position }
  function string(): string {
    const start = position++
    while (position < raw.length) {
      const c = raw[position++]
      if (c === '\\') ++position
      else if (c === '"') {
        const result = JSON.parse(raw.slice(start, position)) as string
        unicode(result)
        return result
      }
    }
    return invalid()
  }
  function value(depth: number): ContentJson {
    space()
    const c = raw[position]
    if (c === '"') return string()
    if (c === '{' || c === '[') {
      if (depth >= maxDepth) invalid()
      ++position; space()
      if (c === '[') {
        const items: ContentJson[] = []
        if (raw[position] !== ']') for (;;) {
          items.push(value(depth + 1)); space()
          if (raw[position] !== ',') break
          ++position
        }
        if (raw[position++] !== ']') invalid()
        return { kind: 'array', items }
      }
      const entries: [string, ContentJson][] = []
      const seen = new Set<string>()
      if (raw[position] !== '}') for (;;) {
        space()
        if (raw[position] !== '"') invalid()
        const key = string()
        if (seen.has(key)) invalid()
        seen.add(key); space()
        if (raw[position++] !== ':') invalid()
        entries.push([key, value(depth + 1)]); space()
        if (raw[position] !== ',') break
        ++position
      }
      if (raw[position++] !== '}') invalid()
      return { kind: 'object', entries }
    }
    for (const literal of ['null', 'true', 'false']) if (raw.startsWith(literal, position)) {
      position += literal.length
      return literal === 'null' ? null : literal === 'true'
    }
    const number = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(raw.slice(position))?.[0]
    if (!number) return invalid()
    position += number.length
    return { kind: 'number', raw: number }
  }
  const result = value(0)
  space()
  if (position !== raw.length) invalid()
  return result
}

export function stringifyContentJson(value: ContentJson): string {
  function render(v: ContentJson, depth: number): string {
    if (v === null) return 'null'
    if (typeof v === 'boolean') return v ? 'true' : 'false'
    if (typeof v === 'string') { unicode(v); return JSON.stringify(v) }
    if (!v || typeof v !== 'object') return invalid()
    if (v.kind === 'number') {
      if (!numeric.test(v.raw)) return invalid()
      return v.raw
    }
    if (depth >= maxDepth) return invalid()
    if (v.kind === 'array') return '[' + v.items.map(item => render(item, depth + 1)).join(',') + ']'
    if (v.kind !== 'object') return invalid()
    const seen = new Set<string>()
    return '{' + v.entries.map(([key, item]) => {
      unicode(key)
      if (seen.has(key)) invalid()
      seen.add(key)
      return JSON.stringify(key) + ':' + render(item, depth + 1)
    }).join(',') + '}'
  }
  const result = render(value, 0)
  if (bytes(result) > maxBytes) invalid()
  return result
}

export function replaceContentField(root: ContentJson, path: string[], value: ContentJson): ContentJson {
  if (!path.length || path.length > maxDepth) invalid()
  function replace(node: ContentJson, index: number): ContentJson {
    if (node === null || typeof node !== 'object' || node.kind !== 'object') return invalid()
    const key = path[index]
    const found = node.entries.findIndex(([name]) => name === key)
    const old = found >= 0 ? node.entries[found][1] : { kind: 'object' as const, entries: [] }
    const updated = index === path.length - 1 ? value : replace(old, index + 1)
    const entries: [string, ContentJson][] = node.entries.map(([name, entry]) => [name, name === key ? updated : entry])
    if (found < 0) entries.push([key, updated])
    return { kind: 'object', entries }
  }
  const result = replace(root, 0)
  stringifyContentJson(result)
  return result
}
