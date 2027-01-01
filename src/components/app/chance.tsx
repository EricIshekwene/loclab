// Another head at the press of a button, with the way back beside it. On a
// phone they are part of the time card.
import {Dices, Redo2, Undo2} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab} from '@/state/lab'
import {command} from './top-bar'

export function Chance({small = false}: {small?: boolean}) {
  const undo = useCase(c => c.canUndo), dropped = useLab(s => s.dropped > 0), redo = useCase(c => c.canRedo) || dropped, locked = useCase(c => c.locks.length) ?? 0
  const about = `Another head by chance. ${locked ? `${locked} locked settings stay as they are.` : 'Lock a setting to keep it.'}`
  // Both keep their places, so that a second press never hits the other one.
  const steps = (undo || redo) && <>
    <Button variant="ghost" size="icon" className="rounded-full" disabled={!undo} onClick={() => lab.undo()} aria-label="Undo" hint="Undo the last change" why="There is nothing to undo" keys={command + 'Z'}><Undo2 /></Button>
    <Button variant="ghost" size="icon" className="rounded-full" disabled={!redo} onClick={() => lab.redo()} aria-label="Redo" hint="Do the change again that you took back" why="There is nothing to do again" keys={command + '⇧Z'}><Redo2 /></Button>
  </>
  if (small) return (
    <div className="flex items-center">
      {steps}
      <Button variant="ghost" size="icon" className="rounded-full" onClick={() => lab.randomize()} aria-label="Randomize" hint={about}><Dices className="size-5 text-primary" /></Button>
    </div>
  )
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      {steps && <div className="floating flex h-11 animate-in items-center rounded-full px-1 fade-in-0">{steps}</div>}
      <Button variant="ghost" className="floating h-11 gap-2 rounded-full px-4 hover:bg-muted" onClick={() => lab.randomize()} aria-label="Randomize" hint={about}>
        <Dices className="size-5 text-primary" />Randomize
      </Button>
    </div>
  )
}
