import { useTranslation } from 'react-i18next'
import type { ModuleKey } from '../api/types'
import { cn } from '../lib/cn'

export const MODULE_KEYS: ModuleKey[] = ['members', 'dues', 'donations', 'expenses', 'reports', 'notices', 'campaigns', 'funds']

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-brand' : 'bg-slate-300')}
    >
      <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}

export function ModuleToggles({ value, onChange }: { value: Record<ModuleKey, boolean>; onChange: (v: Record<ModuleKey, boolean>) => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {MODULE_KEYS.map((k) => (
        <div key={k} className="flex items-center justify-between rounded-xl px-4 py-3 ring-1 ring-slate-200">
          <span className="text-sm font-medium">{t(`settings.moduleNames.${k}`)}</span>
          <Switch checked={value[k]} label={t(`settings.moduleNames.${k}`)} onChange={(v) => onChange({ ...value, [k]: v })} />
        </div>
      ))}
    </div>
  )
}
