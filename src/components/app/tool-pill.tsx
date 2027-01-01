// What the hand can do while real physics is on. A drag on the hair then does something else than turn the view, so
// that stands in sight, and physics can be switched off again right here.
import {X} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {tools} from '@/panels/tools'
import {lab, useLab, useSettings, type AppState} from '@/state/lab'
import {canPull, moves, tied, viewOf} from '@/state/views'
import {Hint} from './hint'

// The tests with crossing hairs have tools of their own, which need no physics.
const ofTest = ({tool}: AppState) => tool !== 'look' && !moves(tool)
export const pillShown = (s: AppState) => s.physics || ofTest(s)

export function ToolPill({small = false}: {small?: boolean}) {
  const shown = useLab(pillShown), physics = useLab(s => s.physics), tool = useLab(s => s.tool), workspace = useLab(s => s.workspace), settings = useSettings()
  if (!shown) return null
  const offered = physics ? tools.filter(t => viewOf(workspace).tools.includes(t.tool) && t.tool !== 'move') : tools.filter(t => t.tool === tool), end = physics ? 'Switch real physics off' : 'Put this tool down'
  return (
    <div role="toolbar" aria-label={physics ? 'Real physics' : 'The tool in the hand'} className="floating pointer-events-auto flex h-10 animate-in items-center gap-0.5 rounded-full p-1 fade-in-0 slide-in-from-top-1 pointer-coarse:h-11">
      {offered.map(({tool: id, name, help, key, icon: Icon}) => {
        const can = canPull(id, workspace, settings), held = tool === id
        return (
          <Hint key={id} text={can ? help : tied} keys={key} side="bottom">
            <Button variant="ghost" size={small ? 'icon-sm' : 'sm'} aria-pressed={held} aria-disabled={!can} aria-label={small ? name : undefined} onClick={() => { if (can) lab.setTool(held && physics ? 'look' : id) }}
              className={cn('rounded-full text-[13px] text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground pointer-coarse:h-9', small ? 'pointer-coarse:w-10' : 'px-3', !can && 'opacity-50')}>
              <Icon className={cn('size-4', held && 'text-primary')} strokeWidth={1.8} />{!small && name}
            </Button>
          </Hint>
        )
      })}
      <Hint text={end} keys="Esc" side="bottom">
        <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground pointer-coarse:size-9" onClick={() => physics ? void lab.physics(false) : lab.setTool('look')} aria-label={end}><X /></Button>
      </Hint>
    </div>
  )
}
