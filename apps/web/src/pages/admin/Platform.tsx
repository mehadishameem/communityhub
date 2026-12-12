import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { PlatformCommunity } from '../../api/types'
import { usePlatformCommunities, usePlatformReview } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, SectionTitle, Toast } from '../../components/ui'
import { cn } from '../../lib/cn'

const TONE = { pending: 'amber', active: 'green', rejected: 'red', closed: 'slate' } as const
const FILTERS = ['pending', 'active', 'rejected', 'closed', undefined] as const

/** CommunityHub administrators approve new communities, close or reopen them, and set custom domains. */
export default function Platform() {
  const { t, i18n } = useTranslation()
  const { session } = useSession()
  const [filter, setFilter] = useState<PlatformCommunity['status'] | undefined>('pending')
  const { data, isLoading } = usePlatformCommunities(filter)
  const review = usePlatformReview()
  const [toast, setToastRaw] = useState<string | null>(null)
  const setToast = (m: string) => {
    setToastRaw(m)
    setTimeout(() => setToastRaw(null), 3000)
  }
  const [rejecting, setRejecting] = useState<PlatformCommunity | null>(null)
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<PlatformCommunity | null>(null)
  const [domains, setDomains] = useState('')

  if (!session?.platformAdmin) return <Empty>{t('common.error')}</Empty>
  const name = (c: PlatformCommunity) => (i18n.language === 'bn' ? c.name.bn || c.name.en : c.name.en || c.name.bn)
  const act = (c: PlatformCommunity, status: PlatformCommunity['status'], reason?: string) =>
    review.mutate(
      { id: c.id, status, note: reason },
      { onSuccess: () => setToast(`${name(c)}: ${t(`platform.status.${status}`)}`), onError: (e) => setToast(e.message) },
    )

  return (
    <div className="space-y-6">
      <SectionTitle title={t('platform.admin')} subtitle={t('platform.adminSub')} />
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f ?? 'all'} onClick={() => setFilter(f)}
            className={cn('rounded-full px-3.5 py-1.5 text-sm ring-1 ring-line', filter === f ? 'bg-ink text-white ring-ink' : 'bg-white text-muted hover:text-ink')}>
            {f ? t(`platform.status.${f}`) : t('platform.all')}
          </button>
        ))}
      </div>
      {isLoading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty>{t('platform.directoryEmpty')}</Empty>
      ) : (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <Link to={`/c/${c.slug}`} className="font-semibold hover:underline">{name(c)}</Link>
                    <p className="text-sm text-muted">/c/{c.slug} · {new Date(c.createdAt).toLocaleDateString(i18n.language === 'bn' ? 'bn-BD' : 'en-GB')} · {t('platform.membersCount', { n: c.members })}</p>
                  </div>
                  <Badge tone={TONE[c.status]}>{t(`platform.status.${c.status}`)}</Badge>
                </div>
                <p className="text-sm">
                  <span className="text-muted">{t('platform.owners')}: </span>
                  {c.owners.map((o) => [o.name, o.phone, o.email].filter(Boolean).join(' · ')).join(', ') || '—'}
                </p>
                {c.domains.length > 0 && <p className="text-sm text-muted">{c.domains.join(', ')}</p>}
                {c.reviewNote && <p className="text-sm text-muted">“{c.reviewNote}”</p>}
                <div className="flex flex-wrap gap-2">
                  {c.status === 'pending' && (
                    <>
                      <Button size="sm" disabled={review.isPending} onClick={() => act(c, 'active')}>{t('platform.approve')}</Button>
                      <Button size="sm" variant="secondary" onClick={() => { setRejecting(c); setNote('') }}>{t('platform.reject')}</Button>
                    </>
                  )}
                  {c.status === 'active' && c.slug !== 'gunaighor' && (
                    <Button size="sm" variant="secondary" disabled={review.isPending} onClick={() => act(c, 'closed')}>{t('platform.close')}</Button>
                  )}
                  {(c.status === 'closed' || c.status === 'rejected') && (
                    <Button size="sm" variant="secondary" disabled={review.isPending} onClick={() => act(c, 'active')}>{t('platform.reopen')}</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(c); setDomains(c.domains.join(', ')) }}>{t('platform.domains')}</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={t('platform.reject')}>
        <div className="space-y-4">
          <Field label={t('platform.reason')}><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Button onClick={() => { if (rejecting) act(rejecting, 'rejected', note); setRejecting(null) }}>{t('platform.reject')}</Button>
        </div>
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={t('platform.domains')}>
        <div className="space-y-4">
          <Field label={t('platform.domains')} hint={t('platform.domainsHelp')}><Input value={domains} placeholder="gunaighor.org" onChange={(e) => setDomains(e.target.value)} /></Field>
          <Button
            disabled={review.isPending}
            onClick={() =>
              editing &&
              review.mutate(
                { id: editing.id, domains: domains.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean) },
                { onSuccess: () => { setEditing(null); setToast(t('common.saved')) }, onError: (e) => setToast(e.message) },
              )
            }
          >
            {t('common.save')}
          </Button>
        </div>
      </Modal>
      <Toast message={toast} />
    </div>
  )
}
