import { useTranslation } from 'react-i18next'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import { useCommunity } from '../../api/hooks'
import { Card, SectionTitle } from '../../components/ui'

export default function Contact() {
  const { t } = useTranslation()
  const { data: c } = useCommunity()
  if (!c) return null
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <SectionTitle title={t('nav.contact')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <Phone className="mb-3 text-brand" />
          <ul className="space-y-2 text-sm">
            {c.contact.phones.map((p) => (
              <li key={p.number}>
                <a href={`tel:${p.number}`} className="font-medium hover:text-brand">{p.number}</a> <span className="text-muted">· {p.name}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <Mail className="mb-3 text-brand" />
          <a href={`mailto:${c.contact.email}`} className="text-sm font-medium hover:text-brand">{c.contact.email}</a>
        </Card>
        <Card>
          <MapPin className="mb-3 text-brand" />
          <p className="text-sm">{c.contact.address}</p>
          {c.contact.mapUrl && <a href={c.contact.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex py-1 text-sm font-medium text-brand hover:underline">{t('home.seeMap')} ↗</a>}
        </Card>
        {c.contact.hours && (
          <Card>
            <Clock className="mb-3 text-brand" />
            <p className="text-sm">{t('home.hours')}: {c.contact.hours}</p>
          </Card>
        )}
      </div>
    </div>
  )
}
