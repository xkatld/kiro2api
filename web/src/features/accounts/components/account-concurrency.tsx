import { useState } from 'react'
import { Input } from '@/components/ui/input'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { type Account } from '@/lib/api'
import { cn } from '@/lib/utils'

type Props = {
  account: Account
  on_change: (account: Account, value: number) => void
}

export function AccountConcurrencyCell({ account, on_change }: Props) {
  const [value, set_value] = useState(String(account.concurrency_limit ?? 0))
  const full = (account.active ?? 0) >= (account.limit ?? 1)

  const commit = () => {
    const next = Math.min(1000, Math.max(0, Math.floor(Number(value) || 0)))
    if (next !== (account.concurrency_limit ?? 0)) on_change(account, next)
    else set_value(String(account.concurrency_limit ?? 0))
  }

  return (
    <div className='flex items-center gap-1.5'>
      <span
        className={cn(
          'text-xs tabular-nums',
          full ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-muted-foreground'
        )}
        title='当前活跃请求 / 并发上限'
      >
        {account.active ?? 0}/{account.limit ?? 0}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Input
            type='number'
            min={0}
            max={1000}
            value={value}
            onChange={(e) => set_value(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
            }}
            className='h-7 w-14 px-1.5 text-xs tabular-nums'
          />
        </TooltipTrigger>
        <TooltipContent>单账号并发上限，0 为跟随全局默认</TooltipContent>
      </Tooltip>
    </div>
  )
}
