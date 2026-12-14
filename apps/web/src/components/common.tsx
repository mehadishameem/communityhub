import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Languages, RotateCcw } from 'lucide-react'
import type { Community, L, ModuleKey } from '../api/types'
import { useCommunity } from '../api/hooks'
import { api, DEMO } from '../api/client'
import { Empty } from './ui'

export const Logo = ({ community, size = 36 }: { community: Community; size?: number }) =>
  community.logoUrl ? (
    <span className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white" style={{ width: size, height: size }} aria-hidden>
      <img src={community.logoUrl} alt="" className="h-full w-full object-contain" />
    </span>
  ) : (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-brand font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.34 }}
      aria-hidden
    >
      {community.logoText}
    </span>
  )

export const useLocalName = (community?: Community) => {
  const { i18n } = useTranslation()
  if (!community) return ''
  const n = community.name
  return (i18n.language === 'bn' ? n?.bn || n?.en : n?.en || n?.bn) || community.slug || ''
}

/** Picks the current language from a two-language text. */
export const useL = () => {
  const { i18n } = useTranslation()
  return (text?: L) => (text ? (i18n.language === 'bn' ? text.bn || text.en : text.en || text.bn) : '')
}

export function LangToggle({ className = '' }: { className?: string }) {
  const { i18n } = useTranslation()
  const next = i18n.language === 'bn' ? 'en' : 'bn'
  return (
    <button
      onClick={() => i18n.changeLanguage(next)}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-paper-2 ${className}`}
      aria-label="Switch language"
    >
      <Languages size={16} />
      {next === 'en' ? 'English' : 'বাংলা'}
    </button>
  )
}

/** Applies the community's colours to the whole app through CSS variables. */
export function BrandTheme({ community }: { community?: Community }) {
  useEffect(() => {
    if (!community) return
    const root = document.documentElement
    root.style.setProperty('--brand', community.brand)
    root.style.setProperty('--accent', community.accent)
    document.title = community.name?.en || community.name?.bn || 'CommunityHub'
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!icon) {
      icon = document.createElement('link')
      icon.rel = 'icon'
      document.head.appendChild(icon)
    }
    if (community.logoUrl) icon.href = community.logoUrl
  }, [community])
  return null
}

export function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  const { data } = useCommunity()
  const { t } = useTranslation()
  if (data && !data.modules[module]) {
    return <Empty>{t(`settings.moduleNames.${module}`)}: off</Empty>
  }
  return <>{children}</>
}

export function DemoBanner() {
  return DEMO ? <DemoBannerInner /> : null
}

function DemoBannerInner() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const reset = async () => {
    await api('/demo/reset', { method: 'POST' })
    await qc.invalidateQueries()
  }
  return (
    <div className="flex items-center justify-center gap-3 bg-ink px-4 py-1.5 text-xs text-white/75">
      <span>{t('common.demo')}</span>
      <button onClick={reset} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
        <RotateCcw size={12} /> {t('common.resetDemo')}
      </button>
    </div>
  )
}

/** Shown while the free server wakes up (or any other temporary failure), with a retry button. */
export function ServerWaking({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold">{t('common.wakingTitle')}</h1>
      <p className="max-w-sm text-sm text-muted">{t('common.wakingBody')}</p>
      <button onClick={onRetry} className="mt-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white">{t('common.retry')}</button>
    </div>
  )
}

/**
 * Any crash inside a page: a friendly message instead of the raw error. Reloading also clears the
 * saved copy of the data, in case a bad answer was saved.
 */
export function CrashPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  console.error(error)
  const reload = () => {
    try {
      localStorage.removeItem('communityhub-cache-v1')
    } catch {
      /* private mode */
    }
    window.location.reload()
  }
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold">{t('common.crashTitle')}</h1>
      <p className="max-w-sm text-sm text-muted">{t('common.crashBody')}</p>
      <button onClick={reload} className="mt-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white">{t('common.reload')}</button>
    </div>
  )
}
