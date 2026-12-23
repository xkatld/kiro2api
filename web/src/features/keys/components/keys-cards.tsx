import {
  Copy,
  KeyRound,
  MoreHorizontal,
  Power,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { type ApiKey, format_time, mask_key } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'

type KeysCardsProps = {
  data: ApiKey[]
  first_loading: boolean
  on_toggle: (key: ApiKey) => void
  on_rotate: (key: ApiKey) => void
  on_delete: (key: ApiKey) => void
}

function copy_key(key: string) {
  navigator.clipboard?.writeText(key)
  toast.success('已复制密钥')
}

function limits_text(k: ApiKey) {
  const parts = [
    k.rpm ? `${k.rpm} 次/分` : '',
    k.daily_limit ? `${k.daily_limit} 次/日` : '',
    k.concurrency ? `并发 ${k.concurrency}` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : '默认'
}

export function KeysCards({
  data,
  first_loading,
  on_toggle,
  on_rotate,
  on_delete,
}: KeysCardsProps) {
  if (first_loading) {
    return (
      <div className='space-y-3'>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className='rounded-lg border p-3'>
            <Skeleton className='h-4 w-32' />
            <Skeleton className='mt-2 h-3 w-44' />
          </div>
        ))}
      </div>
    )
  }
  if (!data.length) {
    return (
      <div className='flex flex-col items-center gap-2 rounded-lg border py-12 text-center text-sm text-muted-foreground'>
        <KeyRound className='size-8 opacity-40' />
        暂无密钥，先创建一个
      </div>
    )
  }
  return (
    <div className='space-y-3'>
      {data.map((k) => (
        <div key={k.id} className='rounded-lg border bg-card p-3'>
          <div className='flex items-start justify-between gap-2'>
            <div className='min-w-0 flex-1'>
              <div className='truncate text-sm font-medium'>{k.name}</div>
              <button
                type='button'
                className='mt-1 flex items-center gap-1.5 text-muted-foreground hover:text-foreground'
                onClick={() => copy_key(k.key)}
              >
                <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-xs'>
                  {mask_key(k.key)}
                </code>
                <Copy className='size-3.5' />
              </button>
            </div>
            <div className='flex shrink-0 items-center gap-1'>
              <Badge
                variant='outline'
                className={
                  k.enabled
                    ? 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent bg-muted text-muted-foreground'
                }
              >
                {k.enabled ? '启用' : '禁用'}
              </Badge>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant='ghost' className='h-8 w-8 p-0'>
                    <span className='sr-only'>打开菜单</span>
                    <MoreHorizontal className='h-4 w-4' />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-44'>
                  <DropdownMenuLabel className='truncate'>
                    {k.name}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => on_toggle(k)}>
                    <Power />
                    {k.enabled ? '禁用' : '启用'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => on_rotate(k)}>
                    <RefreshCw />
                    轮换密钥
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => copy_key(k.key)}>
                    <Copy />
                    复制密钥
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant='destructive'
                    onClick={() => on_delete(k)}
                  >
                    <Trash2 />
                    删除
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div className='mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
            <span>{limits_text(k)}</span>
            <span className='max-w-44 truncate'>
              {k.models.length ? k.models.join(', ') : '全部模型'}
            </span>
          </div>
          <div className='mt-2 flex items-center justify-between text-xs text-muted-foreground'>
            <span className='tabular-nums'>
              {k.requests} 请求 ·{' '}
              <span className={cn(k.errors > 0 && 'text-destructive')}>
                {k.errors} 错误
              </span>
            </span>
            <span>最近 {format_time(k.last_used_at)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}