import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTranslation } from 'react-i18next'
import { money, monthName } from '../lib/format'

export function MonthlyChart({ data }: { data: { month: number; collected: number; spent: number }[] }) {
  const { t } = useTranslation()
  const rows = data.map((d) => ({ name: monthName(d.month, 'short'), in: d.collected / 100, out: d.spent / 100 }))
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ left: -10, right: 4, top: 4 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
          <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
          <Tooltip formatter={(v) => money(Number(v) * 100)} cursor={{ fill: '#f1f5f9' }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="in" name={t('dash.in')} fill="var(--brand)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="out" name={t('dash.out')} fill="var(--accent)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
