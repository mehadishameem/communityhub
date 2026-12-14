import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface GoogleId {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

let loading: Promise<void> | null = null
/** Starts downloading Google's sign-in script. Safe to call many times; the login page calls it as soon as it opens. */
export const loadScript = () =>
  (loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('Google sign-in could not load'))
    }
    document.head.appendChild(s)
  }))

/** Google's own "Sign in with Google" button. Gives the signed ID token to onCredential. */
export function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const { i18n } = useTranslation()
  const [ready, setReady] = useState(false)
  const cb = useRef(onCredential)
  cb.current = onCredential
  useEffect(() => {
    let live = true
    loadScript()
      .then(() => {
        if (!live || !ref.current || !window.google) return
        window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => cb.current(r.credential) })
        window.google.accounts.id.renderButton(ref.current, {
          theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: i18n.language === 'bn' ? 'bn' : 'en',
          width: Math.min(ref.current.offsetWidth || 320, 400),
        })
        setReady(true)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [clientId, i18n.language])
  // A grey pill holds the place until Google's button is drawn, so nothing jumps.
  return (
    <div className="relative min-h-[44px] w-full">
      {!ready && <span aria-hidden className="absolute inset-x-0 top-0 mx-auto block h-11 max-w-[400px] animate-pulse rounded-full bg-paper-2" />}
      <div ref={ref} className="flex min-h-[44px] w-full justify-center" />
    </div>
  )
}
