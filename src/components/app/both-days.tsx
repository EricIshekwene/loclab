// The day before something is done to the hair, and that day itself. One press each, so that what it does can be seen back and forth.
import {Button} from '@/components/ui/button'
import {useDay} from '@/state/lab'
import {goTo} from './exact-time'
import {whole} from './stats'
import {screenNow} from './use-screen'

// What goes once somebody looks at the hair: on a small screen the window of a mark would lie right over the roots.
export const folds = 'in-data-looking:hidden'
const look = (button: HTMLElement) => { if (screenNow() !== 'wide') button.closest<HTMLElement>('[data-slot=popover-content]')?.setAttribute('data-looking', '') }

export function BothDays({day}: {day: number}) {
  const now = useDay(), show = (to: number, word: string, hint: string) => (
    <Button type="button" variant="secondary" size="sm" aria-pressed={now === to} onClick={e => { look(e.currentTarget); goTo(to) }} hint={hint} className="tabular aria-pressed:bg-accent aria-pressed:text-accent-foreground">
      {word}{' '}<span className="font-normal text-muted-foreground in-aria-pressed:text-accent-foreground">day {whole(to)}</span>
    </Button>
  )
  if (day < 1) return null
  return <div role="group" aria-label="Before and after" className="grid grid-cols-2 gap-1.5">{show(day - 1, 'Before', 'Shows the hair one day earlier')}{show(day, 'After', 'Shows the hair once it is done')}</div>
}
