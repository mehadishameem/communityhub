import type { Schema } from 'mongoose'

/**
 * Plugin so a document sent to the website looks like the website's own types:
 * `id` instead of `_id`, no `__v`, no `communityId`, no timestamps.
 */
export function clientJsonPlugin(schema: Schema) {
  schema.set('toJSON', {
    versionKey: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id)
      delete ret._id
      delete ret.communityId
      // Pledges keep their own createdAt day (a string); timestamps (Dates) are dropped.
      if (ret.createdAt instanceof Date) delete ret.createdAt
      delete ret.updatedAt
      return ret
    },
  })
}

/** The same shape for a `.lean()` result. */
export function toClient<T extends Record<string, unknown>>(doc: T): Omit<T, '_id' | '__v' | 'communityId' | 'createdAt' | 'updatedAt'> & { id: string } {
  const { _id, __v, communityId, createdAt, updatedAt, ...rest } = doc as Record<string, unknown>
  void __v
  void communityId
  void updatedAt
  return { id: String(_id), ...rest, ...(typeof createdAt === 'string' ? { createdAt } : {}) } as never
}
