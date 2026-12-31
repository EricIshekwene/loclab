// The five groups of settings. One card is open at a time.
import {FlaskConical, Hand, ScanFace, Sprout, Waves, type LucideIcon} from 'lucide-react'
import {cn} from 'cn'
import {lab, useLab, type PanelName} from '@/state/lab'

export const panels: {name: PanelName; label: string; icon: LucideIcon; about: string}[] = [
  {name: 'hair', label: 'Hair', icon: Waves, about: 'Number, length and look of the locs'},
  {name: 'head', label: 'Head', icon: ScanFace, about: 'Shape of the head and the scalp'},
  {name: 'growth', label: 'Growth', icon: Sprout, about: 'How the hair grows, locks and is cared for'},
  {name: 'motion', label: 'Motion', icon: Hand, about: 'Pull, turn, gravity and how the hair moves'},
  {name: 'tests', label: 'Tests', icon: FlaskConical, about: 'Contact, crossing hairs and trial plans'},
]

export function Rail({flat = false}: {flat?: boolean}) {
  const open = useLab(s => s.panel)
  return (
    <nav aria-label="Settings" className={cn('pointer-events-auto flex gap-1', flat ? 'justify-between' : 'floating flex-col rounded-[26px] p-1.5')}>
      {panels.map(({name, label, icon: Icon, about}) => (
        <button
          key={name} type="button" title={about} aria-expanded={open === name} aria-controls="panel" onClick={() => lab.show(open === name ? null : name)}
          className={cn('grid justify-items-center gap-1 rounded-[20px] text-[11px] font-medium text-muted-foreground transition-colors outline-none',
            'hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-accent aria-expanded:text-accent-foreground',
            flat ? 'h-13 min-w-14 flex-1 content-center' : 'h-15 w-15 content-center')}
        >
          <Icon className="size-5" strokeWidth={1.8} aria-hidden />{label}
        </button>
      ))}
    </nav>
  )
}
