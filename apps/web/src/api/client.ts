export class ApiError extends Error {
  status: number
  fields?: Record<string, string>
  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

const ORIGIN = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(new URL(`/api/v1${path}`, ORIGIN), {
    method: init?.method ?? 'GET',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = (data as { error?: { message?: string; fields?: Record<string, string> } }).error
    throw new ApiError(res.status, err?.message ?? 'Something went wrong', err?.fields)
  }
  return data as T
}
