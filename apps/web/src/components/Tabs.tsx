import { cn } from '../lib/cn'

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full border border-line bg-white p-1">
      {items.map((i) => (
        <button
          key={i.value}
          role="tab"
          aria-selected={value === i.value}
          onClick={() => onChange(i.value)}
          className={cn('shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition sm:px-5', value === i.value ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
        >
          {i.label}
        </button>
      ))}
    </div>
  )
}
