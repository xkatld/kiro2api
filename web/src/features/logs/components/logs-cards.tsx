import { ScrollText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  format_duration,
  format_number,
  format_time,
  type LogEntry,
} from '@/lib/api'

type LogsCardsProps = {
  data: LogEntry[]
  first_loading: boolean
  on_error: (entry: LogEntry) => void
}

function short_time(ms: number) {
  return format_time(ms).slice(5)
}

export function LogsCards({ data, first_loading, on_error }: LogsCardsProps) {
  if (first_loading) {
    return (
      <div className='space-y-3'>
        {Array.from({ length: 6 }).map((_, i) => (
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
        <ScrollText className='size-8 opacity-40' />
        暂无日志
      </div>
    )
  }
  return (
    <div className='space-y-2'>
      {data.map((entry, index) => (
        <div key={`${entry.ts}-${index}`} className='rounded-lg border bg-card p-2.5'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-2'>
              <Badge
                variant='outline'
                className={
                  entry.ok
                    ? 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent bg-destructive/10 text-destructive'
                }
              >
                {entry.ok ? '成功' : `失败 ${entry.status}`}
              </Badge>
              <span className='text-xs text-muted-foreground'>
                {short_time(entry.ts)}
              </span>
            </div>
            <span className='text-xs tabular-nums text-muted-foreground'>
              {format_duration(entry.duration_ms)}
            </span>
          </div>
          <div className='mt-2 flex items-center justify-between gap-2'>
            <span className='truncate text-sm font-medium'>
              {entry.model || '-'}
            </span>
            <span className='shrink-0 text-xs tabular-nums text-muted-foreground'>
              {format_number(
                (entry.input_tokens ?? 0) + (entry.output_tokens ?? 0)
              )}{' '}
              token
            </span>
          </div>
          <div className='mt-1 flex items-center gap-2 text-xs text-muted-foreground'>
            <span className='truncate'>{entry.key_name || '-'}</span>
            <span>·</span>
            <span className='truncate'>{entry.account_name || '-'}</span>
          </div>
          {entry.error && (
            <button
              type='button'
              className='mt-2 block w-full truncate text-start text-xs text-destructive underline-offset-2 hover:underline'
              onClick={() => on_error(entry)}
            >
              {entry.error}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}