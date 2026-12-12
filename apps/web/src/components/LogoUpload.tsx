import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageUp, Trash2 } from 'lucide-react'
import { Button } from './ui'

const MAX_SIDE = 256

/** Shrinks any picked image to a small square-ish PNG so it stays light to store and load. */
export function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const src = String(reader.result)
      if (file.type === 'image/svg+xml') return resolve(src)
      const img = new Image()
      img.onerror = () => reject(new Error('bad image'))
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}

export function LogoUpload({ value, fallback, brand, onChange }: { value?: string; fallback: string; brand: string; onChange: (url: string | undefined) => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState(false)

  const pick = async (file?: File) => {
    if (!file) return
    setError(false)
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) return setError(true)
    try {
      onChange(await resizeImage(file))
    } catch {
      setError(true)
    }
  }

  return (
    <div className="flex items-center gap-4">
      <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-line">
        {value ? (
          <img src={value} alt="" className="h-full w-full object-contain p-1" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-white" style={{ background: brand }}>{fallback}</span>
        )}
      </span>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()}>
            <ImageUp size={16} /> {value ? t('settings.logoChange') : t('settings.logoUpload')}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
              <Trash2 size={16} /> {t('settings.logoRemove')}
            </Button>
          )}
        </div>
        <p className={error ? 'text-xs text-accent' : 'text-xs text-muted'}>{error ? t('settings.logoError') : t('settings.logoHelp')}</p>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" aria-label={t('settings.logoUpload')} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
    </div>
  )
}
