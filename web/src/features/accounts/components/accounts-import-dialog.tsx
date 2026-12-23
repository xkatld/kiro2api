import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { import_accounts, type ImportResult } from '@/lib/api'

type ImportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}

export function AccountsImportDialog({
  open,
  onOpenChange,
  onDone,
}: ImportDialogProps) {
  const [text, set_text] = useState('')
  const [results, set_results] = useState<ImportResult[] | null>(null)
  const file_ref = useRef<HTMLInputElement>(null)

  const mutation = useMutation({
    mutationFn: () => import_accounts(text),
    onSuccess: (data) => {
      set_results(data.results)
      if (data.imported > 0) toast.success(`已导入 ${data.imported} 个账号`)
      if (data.failed > 0) toast.error(`${data.failed} 个账号失败`)
      onDone()
    },
    onError: (error: Error) => {
      toast.error(error.message)
    },
  })

  const on_file = async (file: File | undefined) => {
    if (!file) return
    const content = await file.text()
    set_text((prev) => (prev.trim() ? `${prev}\n${content}` : content))
  }

  const close = (next: boolean) => {
    if (!next) {
      set_results(null)
    }
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className='sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>从 JSON 导入账号</DialogTitle>
          <DialogDescription>
            粘贴 Kiro 账号 JSON，支持 kiro2api、Kiro Account Manager、kiro-cli、Kiro IDE 与插件导出格式
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-3'>
          <Textarea
            value={text}
            onChange={(e) => set_text(e.target.value)}
            placeholder='[{"email": "user@example.com", "refreshToken": "..."}]'
            className='field-sizing-fixed h-56 resize-none overflow-y-auto font-mono text-xs break-all'
          />
          <div className='flex items-center gap-2'>
            <input
              ref={file_ref}
              type='file'
              accept='.json,application/json'
              multiple
              className='hidden'
              onChange={(e) => {
                for (const file of Array.from(e.target.files ?? [])) on_file(file)
                e.target.value = ''
              }}
            />
            <Button
              variant='outline'
              size='sm'
              onClick={() => file_ref.current?.click()}
            >
              <Upload />
              选择 JSON 文件
            </Button>
            <span className='text-xs text-muted-foreground'>
              {text.length} 字符
            </span>
          </div>

          {results && (
            <div className='max-h-40 space-y-1 overflow-y-auto rounded-md border p-2 text-xs'>
              {results.map((r, i) => (
                <div key={i} className='flex items-start gap-2'>
                  <Badge
                    variant='outline'
                    className={
                      r.ok
                        ? 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-transparent bg-destructive/10 text-destructive'
                    }
                  >
                    {r.ok ? '成功' : '失败'}
                  </Badge>
                  <span className='break-all'>
                    {r.ok ? r.account_id : `${r.account_id || '未知'} ${r.error ?? ''}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={() => close(false)}>
            关闭
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!text.trim() || mutation.isPending}
          >
            {mutation.isPending ? '导入中...' : '导入'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
