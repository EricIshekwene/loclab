// The top of the screen: the menu, and how much of the head is in view.
import {ChevronDown} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {lab, useCase, useLab} from '@/state/lab'
import {views, type View} from '@/state/views'
import {sizeOf} from '@/panels/square'
import {whole} from './stats'
import {Hint} from './hint'
import {Logo} from './marks'

export const command = lab.keyName

export function MenuButton({small = false}: {small?: boolean}) {
  const locs = useCase(c => c.settings.count), length = useCase(c => c.settings.length), wide = useCase(c => c.settings.diameter)
  const crop = useCase(c => !!c.settings.patch), today = useCase(c => c.long), plot = useCase(c => c.plot)
  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5">
      <Hint text="Open, save, search and everything else" keys={command + 'K'}>
        <Button variant="ghost" className={cn('floating h-11 gap-2 rounded-full text-[15px] font-semibold hover:bg-card', small ? 'w-11 p-0' : 'pr-3 pl-2')} onClick={() => lab.store.set({menu: true})} aria-haspopup="dialog" aria-label="LocLab menu">
          <Logo className="size-7" />{!small && <>LocLab<ChevronDown className="text-muted-foreground" /></>}
        </Button>
      </Hint>
      {locs !== undefined && !small && (
        <p className="tabular pl-3 text-xs text-muted-foreground">
          {plot ? `${sizeOf(plot)} · ${whole(plot.hairs)} hairs` : <>{crop ? '2 locs' : `${locs} locs`} · {today ? `about ${Math.round(today)} mm long today` : `${Number(length)} mm long · ${Number(wide)} mm thick`}</>}
        </p>
      )}
    </div>
  )
}

export function Views() {
  const workspace = useLab(s => s.workspace)
  return (
    <Tabs value={workspace} onValueChange={value => void lab.open(value as View)} className="pointer-events-auto">
      <TabsList className="floating h-11! rounded-full bg-card p-1" aria-label="View">
        {views.map(({view, name}) => (
          <TabsTrigger key={view} value={view} className="rounded-full px-4 text-muted-foreground data-active:bg-accent data-active:text-accent-foreground max-md:px-3 max-[23rem]:px-2">{name}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
