import { cn } from '../lib/cn'

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="inline-flex rounded-full border border-line bg-white p-1">
      {items.map((i) => (
        <button
          key={i.value}
          role="tab"
          aria-selected={value === i.value}
          onClick={() => onChange(i.value)}
          className={cn('rounded-full px-5 py-2 text-sm font-medium transition', value === i.value ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
        >
          {i.label}
        </button>
      ))}
    </div>
  )
}
