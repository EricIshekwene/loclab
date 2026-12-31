// A LocLab file can be dropped anywhere on the page.
import {useEffect, useState} from 'react'
import {FolderOpen} from 'lucide-react'
import {openFile} from '@/state/files'

export function DropZone() {
  const [over, setOver] = useState(false)
  useEffect(() => {
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => { if (files(e)) { e.preventDefault(); setOver(true) } }
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false) }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault(); setOver(false)
      const file = e.dataTransfer!.files[0]
      if (file) void openFile(file)
    }
    addEventListener('dragenter', enter); addEventListener('dragover', enter); addEventListener('dragleave', leave); addEventListener('drop', drop)
    return () => { removeEventListener('dragenter', enter); removeEventListener('dragover', enter); removeEventListener('dragleave', leave); removeEventListener('drop', drop) }
  }, [])
  if (!over) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-foreground/25">
      <p className="floating flex items-center gap-3 rounded-full px-6 py-4 font-medium"><FolderOpen className="size-5 text-primary" aria-hidden />Drop the file to open it</p>
    </div>
  )
}
