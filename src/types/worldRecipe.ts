export const WORLD_RECIPE_SCHEMA = 'ultimate-odycer.world-map-recipe.v2'
export const WORLD_RECIPE_UPLOAD_SCHEMA = 'ultimate-odycer.world-recipe-upload-session.v1'
export const WORLD_RECIPE_RECEIPT_SCHEMA = 'ultimate-odycer.world-recipe-publication-receipt.v1'

export interface WorldRecipeOutputDescriptor {
  file: string
  sha256: string
  size_bytes: number
}

export interface WorldRecipeDocument {
  schema: string
  world: {
    name: string
    kind: 'planet' | 'mega_planet'
    projection: string
    radius_m: number
    seed_u64: string
    runtime_scale: {
      meters_per_unit: number
      height_amplitude_units: number
      mesh_resolution: number
      heightmap_sea_level: number
      clamp_sea_level: boolean
    }
  }
  quality: {
    ready_for_runtime: boolean
    dimensions: {
      width: number
      height: number
    }
    errors: unknown[]
  }
  outputs: Record<string, WorldRecipeOutputDescriptor>
  runtime_target: {
    component: string
    height_model: string
  }
}

export interface WorldRecipeSelectedAsset {
  key: string
  descriptor: WorldRecipeOutputDescriptor
  file: File
}

export interface WorldRecipeBundleSelection {
  recipe: WorldRecipeDocument
  recipeFile: File
  recipeSha256: string
  assets: WorldRecipeSelectedAsset[]
  totalSizeBytes: number
  ignoredFileCount: number
}

export interface WorldRecipeUploadFile {
  file: string
  sha256?: string
  received_bytes?: number
  size_bytes: number
  complete?: boolean
}

export interface WorldRecipeUploadSession {
  schema: typeof WORLD_RECIPE_UPLOAD_SCHEMA
  status: 'uploading' | 'ready_to_finalize'
  upload_id: string
  content_id: string
  recipe_sha256: string
  bundle_size_bytes?: number
  max_chunk_bytes: number
  files: WorldRecipeUploadFile[]
  upload_base?: string
  finalize_path?: string
}

export interface WorldRecipeChunkReceipt {
  schema: typeof WORLD_RECIPE_UPLOAD_SCHEMA
  status: 'accepted'
  upload_id: string
  file: string
  received_bytes: number
  size_bytes: number
  complete: boolean
}

export interface WorldRecipeCancelReceipt {
  schema: typeof WORLD_RECIPE_UPLOAD_SCHEMA
  status: 'cancelled'
  upload_id: string
}

export interface WorldRecipeManifestReference {
  planet_id?: string
  content_id: string
  recipe_schema: string
  sha256: string
}

export interface WorldRecipePublicationReceipt {
  schema: typeof WORLD_RECIPE_RECEIPT_SCHEMA
  status: 'published' | 'already_present'
  content_id: string
  recipe_schema: string
  recipe_sha256: string
  file_count: number
  bundle_size_bytes: number
  manifest_reference: WorldRecipeManifestReference
}

export type WorldRecipeBeginResponse =
  | WorldRecipeUploadSession
  | WorldRecipePublicationReceipt

