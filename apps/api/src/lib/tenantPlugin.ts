import type { Schema } from 'mongoose'
import { AppError } from './errors.js'

/**
 * Community isolation. Every model that holds a community's data uses this plugin:
 *  - adds a required, indexed `communityId` field;
 *  - refuses any read, update or delete whose filter does not name a communityId.
 *
 * So a forgotten filter fails loudly instead of quietly returning another community's data.
 * Code that genuinely needs to cross communities (platform admin tools, migrations) must say so
 * explicitly with `.setOptions({ allCommunities: true })`.
 */
export class TenantFilterMissing extends AppError {
  constructor(op: string, model: string) {
    super(500, 'tenant_filter_missing', `${model}.${op} ran without a communityId filter`)
  }
}

/** Use in a schema definition: `communityId: COMMUNITY_ID_FIELD`. */
export const COMMUNITY_ID_FIELD = { type: 'ObjectId', required: true, index: true, immutable: true } as const

const QUERY_OPS = [
  'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
  'countDocuments', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'replaceOne', 'distinct',
] as const

export function hasCommunityFilter(filter: Record<string, unknown> | undefined): boolean {
  if (!filter) return false
  const v = filter.communityId
  if (v === undefined || v === null) return false
  // { communityId: { $exists: false } } or $ne/$nin would be a way around the guard.
  if (typeof v === 'object' && !Array.isArray(v) && !('_bsontype' in v)) {
    const keys = Object.keys(v as object)
    return keys.length > 0 && keys.every((k) => k === '$eq' || k === '$in')
  }
  return true
}

export function tenantPlugin(schema: Schema) {
  // Models may declare the field themselves (so TypeScript sees it); add it if they didn't.
  if (!schema.path('communityId')) schema.add({ communityId: COMMUNITY_ID_FIELD })

  for (const op of QUERY_OPS) {
    schema.pre(op, function () {
      // `this` is the Query
      const q = this as unknown as { getFilter(): Record<string, unknown>; getOptions(): Record<string, unknown>; model: { modelName: string } }
      if (q.getOptions().allCommunities) return
      if (!hasCommunityFilter(q.getFilter())) throw new TenantFilterMissing(op, q.model.modelName)
    })
  }

  schema.pre('aggregate', function () {
    const a = this as unknown as { pipeline(): Record<string, unknown>[]; options: Record<string, unknown>; _model?: { modelName: string } }
    if (a.options?.allCommunities) return
    const first = a.pipeline()[0] as { $match?: Record<string, unknown> } | undefined
    if (!first?.$match || !hasCommunityFilter(first.$match)) throw new TenantFilterMissing('aggregate', a._model?.modelName ?? 'model')
  })
}
