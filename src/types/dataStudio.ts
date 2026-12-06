export type Pane = 'content' | 'players' | 'database'
export type Authority = 'canonical_file' | 'persisted_snapshot' | 'owner_snapshot'
export type Cell =
  | { type: 'text' | 'int64' | 'uint64' | 'decimal' | 'timestamp' | 'json'; value: string }
  | { type: 'bool'; value: boolean }
  | { type: 'null'; value: null }
  | { type: 'unsupported'; value: null; reason: string }
export interface Field { id: string; label: string; type: Cell['type']; nullable: boolean; key_order: number | null }
export interface Resource {
  id: string; pane: Pane; label: string; available: boolean; unavailable_reason: string | null
  authority: Authority; schema_hash: string; writable: false; pageable: boolean; fields: Field[]
}
export interface Catalog { schema_version: 1; resources: Resource[] }
export interface Filter { field: string; op: 'eq' | 'is_null'; value: Cell }
export interface ReadRequest { schema_version: 1; resource_id: string; limit: number; cursor: string | null; filters: Filter[] }
export interface StudioRow { key: Record<string, string> | null; revision: string | null; cells: Record<string, Cell> }
export interface Page { schema_version: 1; resource_id: string; schema_hash: string; authority: Authority; rows: StudioRow[]; next_cursor: string | null; truncated: boolean }
export interface DataStudioService { catalog(): Promise<Catalog>; read(request: ReadRequest): Promise<Page> }
