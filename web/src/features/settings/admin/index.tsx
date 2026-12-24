import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Save } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { HeaderActions } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/page-header'
import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { fetch_admin, update_admin, type AdminSettings } from '@/lib/api'

export function AdminSettings() {
  const { data, isPending } = useQuery({ queryKey: ['admin'], queryFn: fetch_admin })

  return (
    <>
      <Header fixed>
        <HeaderActions />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <PageHeader title='管理员设置' />
        {isPending || !data ? (
          <Skeleton className='h-96 w-full max-w-lg' />
        ) : (
          <AdminForm initial={data} />
        )}
      </Main>
    </>
  )
}

function AdminForm({ initial }: { initial: AdminSettings }) {
  const [username, set_username] = useState(initial.username)
  const [password, set_password] = useState('')
  const [confirm, set_confirm] = useState('')
  const [hours, set_hours] = useState(String(initial.session_hours))
  const [conc, set_conc] = useState(String(initial.account_concurrency))
  const [queue, set_queue] = useState(String(initial.account_queue_timeout))
  const [cache_inject, set_cache_inject] = useState(initial.cache_inject)
  const [cache_estimated, set_cache_estimated] = useState(initial.cache_estimated)

  const save = useMutation({
    mutationFn: () =>
      update_admin({
        username: username.trim(),
        password: password || undefined,
        session_hours: Number(hours),
        account_concurrency: Number(conc),
        account_queue_timeout: Number(queue),
        cache_inject,
        cache_estimated,
      }),
    onSuccess: (result) => {
      if (result.relogin) {
        window.location.href = '/sign-in'
        return
      }
      toast.success('已保存')
      set_password('')
      set_confirm('')
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!username.trim()) return toast.error('用户名不能为空')
    if (password && password.length < 6) return toast.error('密码至少 6 位')
    if (password !== confirm) return toast.error('两次密码不一致')
    const value = Number(hours)
    if (!Number.isFinite(value) || value < 1 || value > 720)
      return toast.error('会话时长 1 到 720 小时')
    const c = Number(conc)
    if (!Number.isInteger(c) || c < 1 || c > 100)
      return toast.error('单账号默认并发 1 到 100')
    const q = Number(queue)
    if (!Number.isInteger(q) || q < 0 || q > 300)
      return toast.error('满载排队秒数 0 到 300')
    save.mutate()
  }

  return (
    <Card className='max-w-lg'>
      <form onSubmit={submit}>
        <CardHeader>
          <CardTitle className='text-base'>账号</CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='space-y-2'>
            <Label htmlFor='admin-username'>用户名</Label>
            <Input
              id='admin-username'
              value={username}
              onChange={(e) => set_username(e.target.value)}
              autoComplete='username'
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='admin-password'>新密码</Label>
            <PasswordInput
              id='admin-password'
              value={password}
              onChange={(e) => set_password(e.target.value)}
              autoComplete='new-password'
              placeholder='留空不修改'
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='admin-confirm'>确认密码</Label>
            <PasswordInput
              id='admin-confirm'
              value={confirm}
              onChange={(e) => set_confirm(e.target.value)}
              autoComplete='new-password'
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='admin-hours'>会话时长</Label>
            <div className='flex items-center gap-2'>
              <Input
                id='admin-hours'
                type='number'
                min={1}
                max={720}
                value={hours}
                onChange={(e) => set_hours(e.target.value)}
                className='w-28'
              />
              <span className='text-sm text-muted-foreground'>小时</span>
            </div>
          </div>
          <div className='space-y-2'>
            <Label htmlFor='admin-conc'>单账号默认并发</Label>
            <Input
              id='admin-conc'
              type='number'
              min={1}
              max={100}
              value={conc}
              onChange={(e) => set_conc(e.target.value)}
              className='w-28'
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='admin-queue'>满载排队秒数</Label>
            <Input
              id='admin-queue'
              type='number'
              min={0}
              max={300}
              value={queue}
              onChange={(e) => set_queue(e.target.value)}
              className='w-28'
            />
          </div>
          <div className='flex items-center justify-between gap-2'>
            <Label htmlFor='admin-cache-inject'>自动缓存断点</Label>
            <Switch
              id='admin-cache-inject'
              checked={cache_inject}
              onCheckedChange={set_cache_inject}
            />
          </div>
          <div className='flex items-center justify-between gap-2'>
            <Label htmlFor='admin-cache-estimated'>估算缓存命中率</Label>
            <Switch
              id='admin-cache-estimated'
              checked={cache_estimated}
              onCheckedChange={set_cache_estimated}
            />
          </div>
        </CardContent>
        <CardFooter>
          <Button type='submit' disabled={save.isPending}>
            <Save />
            {save.isPending ? '保存中...' : '保存'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
