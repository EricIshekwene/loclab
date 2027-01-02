// What the hand can do while real physics is on. A drag on the hair then does something else than turn the view, so
// that stands in sight, and physics can be switched off again right here. On a small screen each icon has a short
// word under it, as the tools of Threads and IKEA have. While a finger pulls there, nobody needs them: then the bar tells
// how hard it pulls, as the bars of Kino and YouTube do, and the hair stays free.
import {X} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {tools} from '@/panels/tools'
import {lab, useCase, useLab, useSettings, type AppState} from '@/state/lab'
import {hairName, pulledName} from '@/state/names'
import {canPull, moves, tied, viewOf} from '@/state/views'
import {Hint} from './hint'
import {Pulling, usePull} from './pulling'

// The tests with crossing hairs have tools of their own, which need no physics.
const ofTest = ({tool}: AppState) => tool !== 'look' && !moves(tool)
export const pillShown = (s: AppState) => s.physics || ofTest(s)

// Five of them leave room for the small axes on a phone that is 360 points wide.
const stacked = 'h-12 min-w-11.5 flex-col gap-0.5 rounded-2xl px-[3px] text-[11px] leading-tight font-medium'
export function ToolPill({small = false}: {small?: boolean}) {
  const shown = useLab(pillShown), physics = useLab(s => s.physics), tool = useLab(s => s.tool), workspace = useLab(s => s.workspace), settings = useSettings()
  const pull = usePull(), hair = useCase(c => c.released.find(r => r.id === c.hair))
  if (!shown) return null
  if (small && pull) {
    const name = pull.kind === 'hair' && hair ? hairName(hair) : pulledName(pull)
    return <div role="group" aria-label={name} className="floating grid h-14 min-w-60 content-center justify-items-center rounded-[20px] px-5"><Pulling name={name} pull={pull} /></div>
  }
  const offered = physics ? tools.filter(t => viewOf(workspace).tools.includes(t.tool) && t.tool !== 'move') : tools.filter(t => t.tool === tool), end = physics ? 'Switch real physics off' : 'Put this tool down'
  return (
    <div role="toolbar" aria-label={physics ? 'Real physics' : 'The tool in the hand'} className={cn('floating pointer-events-auto flex animate-in items-center gap-0.5 p-1 fade-in-0 slide-in-from-top-1', small ? 'h-14 rounded-[20px]' : 'h-10 rounded-full pointer-coarse:h-11')}>
      {offered.map(({tool: id, name, word, help, key, icon: Icon}) => {
        const can = canPull(id, workspace, settings), held = tool === id
        return (
          <Hint key={id} text={can ? help : tied} keys={key} side="bottom">
            <Button variant="ghost" size="sm" aria-pressed={held} aria-disabled={!can} aria-label={small ? name : undefined} onClick={() => { if (can) lab.setTool(held && physics ? 'look' : id) }}
              className={cn('text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground', small ? stacked : 'rounded-full px-3 text-[13px] max-[799px]:px-2.5 pointer-coarse:h-9', !can && 'opacity-50')}>
              <Icon className={cn('size-4', held && 'text-primary')} strokeWidth={1.8} />{small ? <span aria-hidden>{word}</span> : name}
            </Button>
          </Hint>
        )
      })}
      <Hint text={end} keys="Esc" side="bottom">
        <Button variant="ghost" size={small ? 'sm' : 'icon-sm'} className={cn('text-muted-foreground', small ? stacked : 'rounded-full pointer-coarse:size-9')} onClick={() => physics ? void lab.physics(false) : lab.setTool('look')} aria-label={end}><X />{small && <span aria-hidden>{physics ? 'Off' : 'Done'}</span>}</Button>
      </Hint>
    </div>
  )
}
