import { useTranslation } from 'react-i18next'
import { useCampaigns, useCommunity, useFunds } from '../api/hooks'
import { TODAY } from '../mocks/data'
import { Field, Select } from './ui'

export interface Purpose {
  fund: string
  campaignId: string
}

/**
 * One plain question — "what is this money for?" — instead of two separate
 * fund and appeal dropdowns. Picking an appeal also sets the fund it belongs to.
 */
export function PurposeSelect({ value, onChange, label }: { value: Purpose; onChange: (p: Purpose) => void; label?: string }) {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const { data: funds } = useFunds()
  const { data: campaigns } = useCampaigns()
  const showFunds = !!community?.modules.funds
  const active = community?.modules.campaigns ? (campaigns ?? []).filter((c) => (!c.closed && new Date(c.endsAt) >= TODAY) || c.id === value.campaignId) : []
  if (!showFunds && active.length === 0) return null

  const current = value.campaignId ? `c:${value.campaignId}` : `f:${value.fund}`
  const pick = (v: string) => {
    const [kind, id] = [v.slice(0, 1), v.slice(2)]
    if (kind === 'c') {
      const c = campaigns?.find((x) => x.id === id)
      onChange({ campaignId: id, fund: c?.fund ?? 'general' })
    } else onChange({ campaignId: '', fund: id })
  }

  return (
    <Field label={label ?? t('purpose.label')} hint={t('purpose.hint')}>
      <Select value={current} onChange={(e) => pick(e.target.value)}>
        {showFunds ? (
          <optgroup label={t('purpose.funds')}>
            {funds?.map((f) => <option key={f.id} value={`f:${f.id}`}>{f.name}</option>)}
          </optgroup>
        ) : (
          <option value="f:general">{t('donate.general')}</option>
        )}
        {active.length > 0 && (
          <optgroup label={t('purpose.appeals')}>
            {active.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.title}</option>)}
          </optgroup>
        )}
      </Select>
    </Field>
  )
}
