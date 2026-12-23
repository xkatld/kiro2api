import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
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
      if (data.imported > 0) toast.success(`Imported ${data.imported} accounts`)
      if (data.failed > 0) toast.error(`${data.failed} accounts failed`)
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
          <DialogTitle>Import accounts from JSON</DialogTitle>
          <DialogDescription>
            Paste one or more Kiro account JSON files. Supports kiro2api,
            Kiro Account Manager, kiro-cli, Kiro IDE and plugin exports.
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-3'>
          <Textarea
            value={text}
            onChange={(e) => set_text(e.target.value)}
            placeholder='[{"email": "user@example.com", "refreshToken": "..."}]'
            className='min-h-56 font-mono text-xs'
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
              Choose JSON files
            </Button>
            <span className='text-xs text-muted-foreground'>
              {text.length} chars
            </span>
          </div>

          {results && (
            <div className='max-h-40 space-y-1 overflow-y-auto rounded-md border p-2 text-xs'>
              {results.map((r, i) => (
                <div key={i} className='flex items-start gap-2'>
                  <span
                    className={
                      r.ok ? 'text-emerald-600' : 'text-destructive'
                    }
                  >
                    {r.ok ? 'OK' : 'FAIL'}
                  </span>
                  <span className='break-all'>
                    {r.ok ? r.account_id : `${r.account_id || 'unknown'} ${r.error ?? ''}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={() => close(false)}>
            Close
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!text.trim() || mutation.isPending}
          >
            {mutation.isPending ? 'Importing...' : 'Import'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
