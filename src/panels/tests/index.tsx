// Tests: experiments with the same rules for every case, so that two ideas can be compared.
// The card starts as a short list. Each test has a page of its own.
import type {ComponentType} from 'react'
import {ChevronRight, Columns3, Dices, Minimize2, Route, Unlink, type LucideProps} from 'lucide-react'
import {switchKey} from '#lab/hair/settings.js'
import {Card, closePanel} from '@/components/app/panel'
import {Note} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {lab, useLab} from '@/state/lab'
import {useGrown} from '../grown'
import {ComparePage} from './compare'
import {CrossingPage} from './crossing'
import {PartPage} from './part'
import {PlanPage} from './plan'
import {RootsPage} from './roots'

// `older`: it counts the strands of the older kind of locs.
export interface Test { page: string; name: string; about: string; words: string; icon: ComponentType<LucideProps>; Page: ComponentType; older?: boolean }
export const pages: Test[] = [
  {page: 'plan', name: 'Try many heads', about: 'Twelve trials at once, six of them kept for the final check', words: 'trial plan study seeds batch development evaluation reserved baseline', icon: Dices, Page: PlanPage},
  {page: 'compare', name: 'With and without care', about: 'The same hairs, untouched and retwisted, side by side', words: 'matched growth retwist table csv draw production', icon: Columns3, Page: ComparePage, older: true},
  {page: 'roots', name: 'Press two roots together', about: 'Which hairs touch before, during and after a press', words: 'contact trial press release friction overlap field root', icon: Minimize2, Page: RootsPage, older: true},
  {page: 'part', name: 'Hairs that touch over time', about: 'Follow every touch between two locs while they grow, and pull hairs apart', words: 'parting scan stuck bundle grip pull contact bridge slip', icon: Unlink, Page: PartPage, older: true},
  {page: 'crossing', name: 'Hairs that cross over', about: 'Every hair that reaches the other loc, and test strands to pull', words: 'crossings excursion x01 probe f01 f02 test hairs neighbour', icon: Route, Page: CrossingPage},
]

// What stands in place of a test that does not know the locs on screen.
const NotYet = () => <>
  <Note>This test works with the older kind of locs only, not with real hairs yet.</Note>
  <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => void lab.offer('These are the older locs.', lab.apply({[switchKey]: false}))} hint="Switches “Real hairs only” off. You can undo it.">Change to the older locs</Button>
</>

export function TestsPanel({className}: {className?: string}) {
  const page = useLab(s => s.page), grown = useGrown(), test = pages.find(t => t.page === page)
  if (test) {
    const Page = test.older && grown ? NotYet : test.Page
    return <Card key={page} title={test.name} note={test.about + '.'} back={() => lab.show('tests')} onClose={closePanel} className={className}><Page /></Card>
  }
  return (
    <Card title="Tests" onClose={closePanel} className={className}>
      <ul className="grid gap-1.5">
        {pages.map(({page: to, name, about, icon: Icon}) => (
          <li key={to}>
            <button type="button" data-hint="beside" onClick={() => lab.show('tests', to)} className="flex w-full items-center gap-3 rounded-2xl bg-muted px-3 py-3 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-primary"><Icon className="size-4.5" strokeWidth={1.8} aria-hidden /></span>
              <span className="grid flex-1 gap-0.5"><span className="text-sm font-medium">{name}</span><span className="text-xs leading-snug text-muted-foreground">{about}</span></span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Note className="mt-3">A test here shows what the model does. It is not proof that something is safe on a person.</Note>
    </Card>
  )
}
