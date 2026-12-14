import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Printer } from 'lucide-react'
import { useCommunity, useDonations, useDues, useFunds, useMembers, usePayments } from '../../api/hooks'
import { BrandTheme, Logo, useLocalName } from '../../components/common'
import { useMethodLabel } from '../../components/MethodSelect'
import { Button, Loading } from '../../components/ui'
import { date, money, monthName, yearStr } from '../../lib/format'
import { takaInWords } from '../../lib/banglaWords'

/**
 * A money receipt for a dues payment or a gift, laid out for A5/A4 paper. "Print" opens the
 * browser's print window, where "Save as PDF" keeps a file; Bangla text prints with the page's fonts.
 */
export default function Receipt() {
  const { t, i18n } = useTranslation()
  const { kind, id } = useParams()
  const { data: c } = useCommunity()
  const name = useLocalName(c)
  const payments = usePayments()
  const gifts = useDonations({ all: true })
  const { data: members } = useMembers()
  const { data: funds } = useFunds()
  const payment = kind === 'payment' ? payments.data?.find((p) => p.id === id) : undefined
  const gift = kind === 'gift' ? gifts.data?.find((g) => g.id === id) : undefined
  const { data: dues } = useDues({ memberId: payment?.memberId ?? '' })
  const methodLabel = useMethodLabel()

  if (!c || payments.isLoading || gifts.isLoading) return <div className="p-6"><Loading variant="card" /></div>
  const rec = payment ?? gift
  if (!rec) return <p className="p-10 text-center text-muted">{t('p2.receipt.notFound')}</p>

  const member = members?.find((m) => m.id === (payment?.memberId ?? gift?.memberId))
  const who = payment ? member?.name : gift!.anonymous ? t('common.anonymous') : gift!.donorName
  const when = payment ? payment.paidAt : gift!.date
  const months = payment ? (dues ?? []).filter((d) => payment.dueIds.includes(d.id)).sort((a, b) => a.year - b.year || a.month - b.month).map((d) => `${monthName(d.month, 'short')} ${yearStr(d.year)}`).join(', ') : ''
  const fund = funds?.find((f) => f.id === rec.fund)?.name ?? rec.fund
  const no = `${c.logoText}-${when.slice(0, 4)}-${rec.id.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase()}`
  const rows: [string, string][] = [
    [t('p2.receipt.for'), payment ? t('p2.receipt.months', { months: months || '—' }) : t('p2.receipt.gift')],
    [t('p2.receipt.fund'), fund],
    [t('p2.receipt.method'), methodLabel(rec.method)],
    ...(rec.txnRef ? [[t('p2.receipt.txn'), rec.txnRef] as [string, string]] : []),
  ]

  return (
    <div className="min-h-screen bg-paper-2 py-6 print:bg-white print:py-0">
      <BrandTheme community={c} />
      <div className="mx-auto mb-4 flex max-w-xl items-center justify-between gap-3 px-4 print:hidden">
        <p className="text-xs text-muted">{t('p2.receipt.printHelp')}</p>
        <Button onClick={() => window.print()}><Printer size={16} /> {t('p2.receipt.print')}</Button>
      </div>
      <article className="mx-auto max-w-xl bg-white p-8 shadow-sm ring-1 ring-line print:max-w-none print:shadow-none print:ring-0" lang={i18n.language}>
        <header className="flex items-center gap-4 border-b-2 border-brand pb-4">
          <Logo community={c} size={56} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-semibold leading-tight">{name}</p>
            <p className="text-xs text-muted">{c.contact.address}{c.contact.phones[0] ? ` · ${c.contact.phones[0].number}` : ''}</p>
          </div>
        </header>
        <div className="mt-5 flex items-baseline justify-between gap-3">
          <h1 className="text-lg font-semibold">{t('p2.receipt.title')}</h1>
          <p className="text-sm text-muted">{t('p2.receipt.no')}: <span className="font-mono text-ink">{no}</span></p>
        </div>
        <p className="mt-1 text-right text-sm text-muted">{date(when)}</p>
        <p className="mt-5 text-sm text-muted">{t('p2.receipt.received')}</p>
        <p className="text-xl font-semibold">{who}{member?.memberNo ? <span className="ml-2 text-sm font-normal text-muted">({member.memberNo})</span> : null}</p>
        <dl className="mt-5 divide-y divide-line text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
          ))}
        </dl>
        <div className="mt-5 rounded-xl bg-brand-soft px-4 py-3 print:bg-transparent print:ring-1 print:ring-line">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm">{t('p2.receipt.amount')}</span>
            <span className="font-display text-2xl font-semibold tabular-nums">{money(rec.amount)}</span>
          </div>
          <p className="mt-1 text-sm"><span className="text-muted">{t('p2.receipt.inWords')}:</span> {takaInWords(rec.amount)}</p>
        </div>
        <footer className="mt-12 flex items-end justify-between gap-6 text-xs text-muted">
          <p className="max-w-[60%]">{t('p2.receipt.note')}</p>
          <p className="border-t border-ink/60 px-6 pt-1 text-ink">{t('p2.receipt.signature')}</p>
        </footer>
      </article>
    </div>
  )
}
