import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { BarChart3, Droplet, History, ChevronRight, CircleUser, ShieldCheck, ExternalLink, Gift, Megaphone, Receipt, Settings, UserCog, Users } from 'lucide-react'
import { useCommunity, useMembers, useSlug } from '../../api/hooks'
import { useDonors } from '../../api/blood'
import { can, useSession } from '../../lib/session'
import { Card, SectionTitle } from '../../components/ui'

export default function More() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { session } = useSession()
  const { data: c } = useCommunity()
  const a = `/c/${slug}/admin`
  const manage = can(session, 'members.manage')
  const { data: members } = useMembers()
  const { data: donors } = useDonors({ enabled: manage })
  const pendingMembers = members?.filter((m) => m.status === 'pending').length ?? 0
  const pendingDonors = donors?.filter((d) => d.status === 'pending').length ?? 0
  const items = [
    { to: `${a}/gifts`, label: t('nav.oneTime'), icon: Gift, ok: can(session, 'payments.record') && c?.modules.donations },
    { to: `${a}/members`, label: t('nav.members'), icon: Users, ok: can(session, 'members.manage') && c?.modules.members, badge: pendingMembers },
    { to: `${a}/expenses`, label: t('nav.expenses'), icon: Receipt, ok: can(session, 'expenses.create') && c?.modules.expenses },
    { to: `${a}/reports`, label: t('nav.reports'), icon: BarChart3, ok: can(session, 'reports.view') && c?.modules.reports },
    { to: `${a}/notices`, label: t('nav.notices'), icon: Megaphone, ok: can(session, 'members.manage') && c?.modules.notices },
    { to: `${a}/blood`, label: t('blood.nav'), icon: Droplet, ok: can(session, 'members.manage') && c?.modules.blood, badge: pendingDonors },
    { to: `${a}/history`, label: t('nav.history'), icon: History, ok: can(session, 'reports.view') },
    { to: `${a}/team`, label: t('nav.team'), icon: UserCog, ok: can(session, 'settings.manage') },
    { to: `${a}/settings`, label: t('nav.settings'), icon: Settings, ok: can(session, 'settings.manage') },
    ...(session?.platformAdmin ? [{ to: `${a}/platform`, label: t('platform.admin'), icon: ShieldCheck, ok: true }] : []),
    { to: `${a}/account`, label: t('account.title'), icon: CircleUser, ok: true },
    { to: `/c/${slug}`, label: t('nav.viewSite'), icon: ExternalLink, ok: true },
  ].filter((i) => i.ok) as { to: string; label: string; icon: typeof Gift; badge?: number }[]
  return (
    <>
      <SectionTitle title={t('nav.more')} />
      <Card className="divide-y divide-line/70 p-0">
        {items.map((i) => (
          <Link key={i.to} to={i.to} className="flex items-center gap-3 px-5 py-4 hover:bg-paper">
            <i.icon size={18} className="text-brand" />
            <span className="flex-1 font-medium">{i.label}</span>
            {!!i.badge && <span className="rounded-full bg-accent px-2 text-xs font-semibold text-ink">{i.badge}</span>}
            <ChevronRight size={16} className="text-muted/70" />
          </Link>
        ))}
      </Card>
    </>
  )
}
