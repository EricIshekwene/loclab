// Short messages above the time card. Each one stays as long as it takes to
// read it, and a warning half as long again.
import type React from 'react'
import {toast, type ExternalToast} from 'sonner'

// A button beside the message.
export type Action = NonNullable<Exclude<ExternalToast['cancel'], React.ReactNode>>

const time = (text: string) => Math.max(4000, 2000 + 65 * text.length)
export const tell = (text: string, options?: ExternalToast) => toast(text, {duration: time(text), ...options})
export const warn = (text: string, options?: ExternalToast) => toast.warning(text, {duration: 1.5 * time(text), closeButton: true, ...options})
export const untell = (id: string | number) => { toast.dismiss(id) }
// Of some messages only the newest stands there. One with the same name as a message that is just leaving would leave with it, so each is a new one.
const standing = new Map<string, string | number>()
export function tellAnew(kind: string, text: string, options?: ExternalToast) {
  const last = standing.get(kind)
  if (last !== undefined) untell(last)
  standing.set(kind, tell(text, options))
}
