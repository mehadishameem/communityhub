import { z } from 'zod'

/**
 * Every setting the API needs, checked once at start-up. A missing or malformed value stops the
 * server with a clear message instead of failing later in the middle of a request.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  APP_URL: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(z.url()).min(1)),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  AUDIT_HASH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** Proxies in front of the API: Render = 1; Vercel's /api forwarding + Render = 2. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  /** '1' = new communities go live without approval. */
  AUTO_APPROVE_COMMUNITIES: z.enum(['0', '1']).default('0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
})

export type Config = z.infer<typeof schema>

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    throw new Error(`Invalid settings (environment variables):\n${lines.join('\n')}`)
  }
  return parsed.data
}
