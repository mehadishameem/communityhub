import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'
import { apiBlob, ApiError } from '../api/client'
import { useSlug } from '../api/hooks'
import { useSession } from '../lib/session'
import { Button, Card } from './ui'

/** Owner only: every record of the community as spreadsheet (CSV) files in one .zip. */
export function ExportData() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { session } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (session?.role !== 'owner') return null
  const download = async () => {
    setBusy(true)
    setError(null)
    try {
      const { blob, filename } = await apiBlob(`/communities/${slug}/export.zip`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename ?? `${slug}-data.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <h2 className="font-semibold">{t('exportData.title')}</h2>
      <p className="mb-4 mt-1 text-sm text-muted">{t('exportData.help')}</p>
      <Button type="button" variant="secondary" onClick={download} disabled={busy}>
        <Download size={16} /> {busy ? t('exportData.preparing') : t('exportData.button')}
      </Button>
      {error && <p role="alert" className="mt-3 text-sm text-accent">{error}</p>}
    </Card>
  )
}
