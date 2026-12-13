import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'
import { useDonations, useSummary, useYears } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { Button, Card, Loading, SectionTitle, Select, Stat } from '../../components/ui'
import { MonthlyChart } from '../../components/MonthlyChart'
import { saveFile, xlsxWorkbook, type Sheet } from '../../lib/xlsx'
import { date, money, monthName, num, pct, yearStr } from '../../lib/format'

export default function Reports() {
  const { t } = useTranslation()
  const [year, setYear] = useState(CURRENT_YEAR)
  const { data: s } = useSummary(year)
  const { data: donations } = useDonations()
  const years = useYears()

  /** The year's report as an Excel file, labelled in the language on screen. */
  const exportXlsx = () => {
    if (!s) return
    const tk = (p: number) => p / 100
    const sheets: Sheet[] = [
      {
        name: t('reports.sheetSummary'),
        header: [t('reports.item'), t('reports.amountTaka')],
        rows: [
          [t('home.collected'), tk(s.collected)],
          [t('reports.donations'), tk(s.donations)],
          [t('home.spent'), tk(s.spent)],
          [t('common.due'), tk(s.outstanding)],
          [t('dash.paymentRate'), `${s.membersPaid} / ${s.permanentMembers}`],
        ],
      },
      {
        name: t('dash.monthly'),
        header: [t('reports.month'), t('reports.inTaka'), t('reports.outTaka')],
        rows: s.monthly.map((m) => [monthName(m.month), tk(m.collected), tk(m.spent)]),
      },
      { name: t('reports.top'), header: [t('common.name'), t('reports.amountTaka')], rows: s.topContributors.map((r) => [r.name, tk(r.total)]) },
      { name: t('reports.owing'), header: [t('common.name'), t('reports.amountTaka')], rows: s.topOutstanding.map((r) => [r.name, tk(r.total)]) },
      {
        name: t('reports.donations'),
        header: [t('common.date'), t('common.name'), t('reports.amountTaka')],
        rows: (donations ?? []).filter((d) => d.date.startsWith(String(year))).map((d) => [d.date, d.anonymous ? t('common.anonymous') : d.donorName, tk(d.amount)]),
      },
    ]
    saveFile(xlsxWorkbook(sheets), `report-${year}.xlsx`)
  }

  return (
    <>
      <SectionTitle
        title={t('reports.title')}
        action={
          <div className="flex gap-2">
            <Select aria-label={t('common.year')} value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ width: '7rem' }}>
              {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
            </Select>
            <Button variant="secondary" onClick={exportXlsx}><Download size={16} /> {t('reports.export')}</Button>
          </div>
        }
      />
      {!s ? (
        <Loading variant="stats" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label={t('home.collected')} value={money(s.collected)} />
            <Stat label={t('reports.donations')} value={money(s.donations)} />
            <Stat label={t('home.spent')} value={money(s.spent)} />
            <Stat label={t('common.due')} value={money(s.outstanding)} tone="bad" />
            <Stat label={t('dash.paymentRate')} value={`${num(pct(s.membersPaid, s.permanentMembers))}%`} hint={`${num(s.membersPaid)} / ${num(s.permanentMembers)}`} />
          </div>
          <Card className="mt-6">
            <h2 className="mb-3 font-semibold">{t('dash.monthly')}</h2>
            <MonthlyChart data={s.monthly} />
          </Card>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            {[
              { title: t('reports.top'), rows: s.topContributors, tone: 'text-brand' },
              { title: t('reports.owing'), rows: s.topOutstanding, tone: 'text-accent' },
            ].map((block) => (
              <Card key={block.title}>
                <h2 className="mb-3 font-semibold">{block.title}</h2>
                <ol className="space-y-2.5">
                  {block.rows.map((r, i) => (
                    <li key={r.memberId} className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-paper-2 text-xs font-semibold">{num(i + 1)}</span>
                      <span className="flex-1">{r.name}</span>
                      <span className={`font-semibold tabular-nums ${block.tone}`}>{money(r.total)}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
            <Card>
              <h2 className="mb-3 font-semibold">{t('reports.donations')}</h2>
              <ul className="space-y-2.5">
                {donations?.slice(0, 6).map((d) => (
                  <li key={d.id} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate">{d.anonymous ? t('common.anonymous') : d.donorName}</span>
                      <span className="text-xs text-muted">{date(d.date)}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{money(d.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
