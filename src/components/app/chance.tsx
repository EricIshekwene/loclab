// Another head at the press of a button, with the way back beside it.
import {Dices, Redo2, Undo2} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {lab, useCase} from '@/state/lab'
import {Hint} from './hint'
import {command} from './top-bar'

export function Chance({small = false}: {small?: boolean}) {
  const undo = useCase(c => c.canUndo), redo = useCase(c => c.canRedo), locked = useCase(c => c.locks.length) ?? 0
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      {(undo || redo) && (
        <div className="floating flex h-11 animate-in items-center rounded-full px-1 fade-in-0">
          <Hint text="Undo" keys={command + 'Z'} side="top"><Button variant="ghost" size="icon" className="rounded-full" disabled={!undo} onClick={() => lab.undo()} aria-label="Undo"><Undo2 /></Button></Hint>
          {redo && <Hint text="Redo" keys={command + '⇧Z'} side="top"><Button variant="ghost" size="icon" className="rounded-full" onClick={() => lab.redo()} aria-label="Redo"><Redo2 /></Button></Hint>}
        </div>
      )}
      <Hint side="top" text={`Another head by chance. ${locked ? `${locked} locked settings stay as they are.` : 'Lock a setting to keep it.'}`}>
        <Button variant="ghost" className="floating h-11 gap-2 rounded-full px-4 hover:bg-muted" onClick={() => void lab.randomize()} aria-label="Randomize">
          <Dices className="size-5 text-primary" />{!small && 'Randomize'}
        </Button>
      </Hint>
    </div>
  )
}
