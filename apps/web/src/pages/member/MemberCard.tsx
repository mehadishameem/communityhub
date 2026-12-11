import { useTranslation } from 'react-i18next'
import { QRCodeSVG } from 'qrcode.react'
import { useCommunity, useMembers } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { Logo, useLocalName } from '../../components/common'
import { Loading, SectionTitle } from '../../components/ui'
import { date } from '../../lib/format'

export default function MemberCard() {
  const { t } = useTranslation()
  const { session } = useSession()
  const { data: community } = useCommunity()
  const { data: members } = useMembers()
  const name = useLocalName(community)
  const member = members?.find((m) => m.id === session?.memberId)
  if (!community || !member) return <Loading />

  return (
    <>
      <SectionTitle title={t('portal.card')} />
      <div className="mx-auto max-w-sm overflow-hidden rounded-3xl bg-brand text-white shadow-xl">
        <div className="flex items-center gap-3 p-5">
          <span className="rounded-xl bg-white p-0.5"><Logo community={community} size={40} /></span>
          <p className="font-semibold leading-tight">{name}</p>
        </div>
        <div className="rounded-t-3xl bg-white p-6 text-slate-900">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xl font-bold">{member.name}</p>
              <p className="mt-3 text-xs uppercase tracking-wide text-slate-500">{t('portal.memberNo')}</p>
              <p className="font-mono font-semibold">{member.memberNo}</p>
              <p className="mt-3 text-xs uppercase tracking-wide text-slate-500">{t('portal.since')}</p>
              <p className="font-medium">{date(member.joinedAt)}</p>
              <p className="mt-3 text-xs uppercase tracking-wide text-slate-500">{t('members.blood')}</p>
              <p className="font-semibold text-rose-600">{member.bloodGroup}</p>
            </div>
            <QRCodeSVG value={`https://communityhub.app/c/${community.slug}/verify/${member.memberNo}`} size={112} />
          </div>
        </div>
      </div>
    </>
  )
}
