// The top of the screen: the menu, the two workspaces and what is shown.
import {ChevronDown, Eye} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {lab, useCase, useLab} from '@/state/lab'
import type {Workspace} from '@/sim/protocol'
import {Hint} from './hint'
import {Logo} from './marks'
import {ViewOptions} from './view-options'

export const command = lab.keyName

export function MenuButton({small = false}: {small?: boolean}) {
  const locs = useCase(c => c.settings.count), length = useCase(c => c.settings.length), wide = useCase(c => c.settings.diameter)
  const crop = useCase(c => !!c.settings.patch)
  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5">
      <Hint text="Open, save, search and everything else" keys={command + 'K'}>
        <Button variant="ghost" className={cn('floating h-11 gap-2 rounded-full text-[15px] font-semibold hover:bg-card', small ? 'w-11 p-0' : 'pr-3 pl-2')} onClick={() => lab.store.set({menu: true})} aria-haspopup="dialog" aria-label="LocLab menu">
          <Logo className="size-7" />{!small && <>LocLab<ChevronDown className="text-muted-foreground" /></>}
        </Button>
      </Hint>
      {locs !== undefined && !small && (
        <p className="tabular pl-3 text-xs text-muted-foreground">
          {crop ? '2 locs' : `${locs} locs`} · {Number(length)} mm long · {Number(wide)} mm thick
        </p>
      )}
    </div>
  )
}

export function Workspaces() {
  const workspace = useLab(s => s.workspace)
  return (
    <Tabs value={workspace} onValueChange={value => void lab.open(value as Workspace)} className="pointer-events-auto">
      <TabsList className="floating h-11! rounded-full bg-card p-1" aria-label="What to work on">
        {([['head', 'Full head'], ['pair', 'Two locs']] as const).map(([value, name]) => (
          <TabsTrigger key={value} value={value} className="rounded-full px-4 text-muted-foreground data-active:bg-accent data-active:text-accent-foreground max-md:px-3">{name}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export function ViewButton() {
  return (
    <ViewOptions>
      <Button variant="ghost" size="icon" className="floating pointer-events-auto size-11 rounded-full hover:bg-muted aria-expanded:bg-accent aria-expanded:text-accent-foreground" aria-label="What to show">
        <Eye className="size-5" />
      </Button>
    </ViewOptions>
  )
}
