import { AlertCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { type Account } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AccountRowActions } from './account-row-actions'
import { AccountUsageCell } from './account-usage'
import { state_of, type AccountActions } from './accounts-columns'

type AccountsCardsProps = AccountActions & {
  data: Account[]
  first_loading: boolean
}

export function AccountsCards({
  data,
  first_loading,
  on_refresh,
  on_toggle,
  on_reset,
  on_delete,
}: AccountsCardsProps) {
  if (first_loading) {
    return (
      <div className='space-y-3'>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className='rounded-lg border p-3'>
            <Skeleton className='h-4 w-40' />
            <Skeleton className='mt-2 h-3 w-28' />
            <Skeleton className='mt-3 h-2 w-full' />
          </div>
        ))}
      </div>
    )
  }
  if (!data.length) {
    return (
      <div className='rounded-lg border py-12 text-center text-sm text-muted-foreground'>
        暂无账号，导入 JSON 添加
      </div>
    )
  }
  return (
    <div className='space-y-3'>
      {data.map((account) => {
        const state = state_of(account)
        const stats = account.stats
        return (
          <div key={account.id} className='rounded-lg border bg-card p-3'>
            <div className='flex items-start justify-between gap-2'>
              <div className='min-w-0 flex-1'>
                <div className='flex items-center gap-1.5'>
                  <span className='truncate text-sm font-medium'>
                    {account.account_id}
                  </span>
                  {account.error && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AlertCircle className='size-4 shrink-0 text-destructive' />
                      </TooltipTrigger>
                      <TooltipContent className='max-w-80'>
                        {account.error}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <div className='mt-0.5 truncate text-xs text-muted-foreground'>
                  {[account.login_provider, account.region, account.plan]
                    .filter(Boolean)
                    .join(' · ') || account.id}
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-1'>
                <Badge variant='outline' className={state.className}>
                  {state.label}
                </Badge>
                <AccountRowActions
                  account={account}
                  on_refresh={on_refresh}
                  on_toggle={on_toggle}
                  on_reset={on_reset}
                  on_delete={on_delete}
                />
              </div>
            </div>
            <div className='mt-2'>
              <AccountUsageCell account={account} />
            </div>
            <div className='mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground'>
              <span className='tabular-nums'>
                {stats.requests ?? 0} 请求 ·{' '}
                <span
                  className={cn(
                    (stats.errors ?? 0) > 0 && 'text-destructive'
                  )}
                >
                  {stats.errors ?? 0} 错误
                </span>
              </span>
              <span className='truncate'>
                {account.proxy
                  ? account.proxy.url.replace(/^https?:\/\//, '')
                  : '直连'}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}