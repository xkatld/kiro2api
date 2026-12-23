import { Boxes } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { format_number, type ModelItem } from '@/lib/api'

type ModelsCardsProps = {
  data: ModelItem[]
  first_loading: boolean
  empty_text: string
}

export function ModelsCards({
  data,
  first_loading,
  empty_text,
}: ModelsCardsProps) {
  if (first_loading) {
    return (
      <div className='space-y-3'>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className='rounded-lg border p-3'>
            <Skeleton className='h-4 w-36' />
            <Skeleton className='mt-2 h-3 w-48' />
          </div>
        ))}
      </div>
    )
  }
  if (!data.length) {
    return (
      <div className='flex flex-col items-center gap-2 rounded-lg border py-12 text-center text-sm text-muted-foreground'>
        <Boxes className='size-8 opacity-40' />
        {empty_text}
      </div>
    )
  }
  return (
    <div className='space-y-3'>
      {data.map((m) => (
        <div key={m.id} className='rounded-lg border bg-card p-3'>
          <div className='flex items-start justify-between gap-2'>
            <div className='min-w-0'>
              <div className='truncate text-sm font-medium'>{m.name}</div>
              <div className='truncate text-xs text-muted-foreground'>
                {m.id}
              </div>
            </div>
            <span className='shrink-0 text-xs tabular-nums text-muted-foreground'>
              {m.rate != null ? `${m.rate}x` : '-'}
            </span>
          </div>
          <div className='mt-2 flex flex-wrap gap-1'>
            {m.reasoning && <Badge variant='secondary'>推理</Badge>}
            {m.attachment && <Badge variant='secondary'>图片</Badge>}
            {m.variants.map((v) => (
              <Badge key={v} variant='outline'>
                {v}
              </Badge>
            ))}
          </div>
          <div className='mt-2 flex items-center gap-3 text-xs text-muted-foreground'>
            <span>上下文 {format_number(m.context)}</span>
            <span>输出 {format_number(m.output)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}