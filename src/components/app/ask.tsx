// One question before something that can't be seen again or taken back.
import type {ReactNode} from 'react'
import {AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle} from '@/components/ui/alert-dialog'

export function Ask({open, title, children, yes, no = 'Cancel', also, onYes, onClose}: {
  open: boolean; title: string; children: ReactNode; yes: string; no?: string; also?: {name: string; run(): void}; onYes(): void; onClose(): void
}) {
  return (
    <AlertDialog open={open} onOpenChange={on => { if (!on) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription render={<div className="grid gap-2" />}>{children}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{no}</AlertDialogCancel>
          {also && <AlertDialogAction variant="secondary" onClick={() => { onClose(); also.run() }}>{also.name}</AlertDialogAction>}
          <AlertDialogAction onClick={() => { onClose(); onYes() }}>{yes}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
