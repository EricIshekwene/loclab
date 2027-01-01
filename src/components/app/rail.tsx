// The five groups of settings. One card is open at a time.
import {FlaskConical, Hand, ScanFace, Sprout, Waves, type LucideIcon} from 'lucide-react'
import {cn} from 'cn'
import {lab, useLab, type PanelName} from '@/state/lab'
import {viewOf} from '@/state/views'
import {Hint} from './hint'

export const panels: {name: PanelName; label: string; icon: LucideIcon; about: string}[] = [
  {name: 'hair', label: 'Hair', icon: Waves, about: 'How many locs there are, how long and thick they are, and how they differ'},
  {name: 'head', label: 'Head', icon: ScanFace, about: 'The shape of the head, its skin and its hair roots'},
  {name: 'growth', label: 'Growth', icon: Sprout, about: 'How fast the hair grows, how it locks, and care on a certain day'},
  {name: 'tools', label: 'Tools', icon: Hand, about: 'Pulling by hand, real physics, and what the pull does to scalp and hair'},
  {name: 'tests', label: 'Tests', icon: FlaskConical, about: 'Experiments with fixed rules, to compare two ideas fairly'},
]

// `flat` lies along the lower edge of a phone. `bare` has no words, for a phone on its side.
export function Rail({flat = false, bare = false}: {flat?: boolean; bare?: boolean}) {
  const open = useLab(s => s.panel), here = viewOf(useLab(s => s.workspace)).panels
  return (
    <nav aria-label="Settings" className={cn('pointer-events-auto flex', flat ? 'justify-between gap-1' : bare ? 'floating flex-col rounded-[24px] p-1' : 'floating flex-col gap-1 rounded-[26px] p-1.5')}>
      {panels.filter(p => here.includes(p.name)).map(({name, label, icon: Icon, about}) => (
        <Hint key={name} text={open === name ? 'Close this card' : about} keys={open === name ? 'Esc' : undefined} side={flat ? 'top' : 'right'}><button
          type="button" aria-label={bare ? label : undefined} aria-expanded={open === name} aria-controls="panel" onClick={() => lab.show(open === name ? null : name)}
          className={cn('grid content-center justify-items-center gap-1 rounded-[20px] text-[11px] font-medium text-muted-foreground transition-colors outline-none',
            'hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-accent aria-expanded:text-accent-foreground',
            flat ? 'h-13 min-w-14 flex-1' : bare ? 'size-11' : 'h-15 w-15')}
        >
          <Icon className="size-5" strokeWidth={1.8} aria-hidden />{!bare && label}
        </button></Hint>
      ))}
    </nav>
  )
}
