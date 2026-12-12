import { AwsClient } from 'aws4fetch'

/**
 * Where receipt files are kept. Without R2 settings they go in the database (fine for a few
 * hundred receipts on Atlas's free 512 MB). With Cloudflare R2 (free up to 10 GB) they go there,
 * and the database keeps only the file's name, size and fingerprint.
 */
export interface FileStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer | null>
}

let store: FileStore | null = null

export function configureFiles(opts: { accountId?: string; accessKeyId?: string; secretAccessKey?: string; bucket?: string }) {
  if (!opts.accountId || !opts.accessKeyId || !opts.secretAccessKey || !opts.bucket) {
    store = null
    return
  }
  const aws = new AwsClient({ accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey, service: 's3', region: 'auto' })
  const url = (key: string) => `https://${opts.accountId}.r2.cloudflarestorage.com/${opts.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`
  store = {
    async put(key, data, contentType) {
      const res = await aws.fetch(url(key), { method: 'PUT', body: data, headers: { 'content-type': contentType }, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`File storage refused the upload (${res.status})`)
    },
    async get(key) {
      const res = await aws.fetch(url(key), { signal: AbortSignal.timeout(30_000) })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`File storage error (${res.status})`)
      return Buffer.from(await res.arrayBuffer())
    },
  }
}

/** Tests use an in-memory store. */
export const useFileStore = (s: FileStore | null) => {
  store = s
}
export const fileStore = () => store
