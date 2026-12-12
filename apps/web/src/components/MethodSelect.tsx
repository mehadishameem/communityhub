import { useTranslation } from 'react-i18next'
import type { PayMethod } from '../api/types'
import { Field, Select } from './ui'

/** The three ways money comes in. Older records saved as bKash or Nagad count as mobile banking. */
export const METHODS = ['cash', 'mobile', 'bank'] as const
export type Method = (typeof METHODS)[number]
export const normMethod = (m: PayMethod | string | undefined): Method => (m === 'bank' ? 'bank' : m === 'cash' ? 'cash' : m ? 'mobile' : 'cash')

/** "Cash", "Mobile banking" or "Bank", in the current language. */
export function useMethodLabel() {
  const { t } = useTranslation()
  return (m: PayMethod | string | undefined) => t(`methods.${normMethod(m)}`)
}

export function MethodSelect({ value, onChange }: { value: PayMethod | string; onChange: (m: Method) => void }) {
  const { t } = useTranslation()
  return (
    <Field label={t('common.method')}>
      <Select value={normMethod(value)} onChange={(e) => onChange(e.target.value as Method)}>
        {METHODS.map((m) => <option key={m} value={m}>{t(`methods.${m}`)}</option>)}
      </Select>
    </Field>
  )
}
