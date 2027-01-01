// The head that the locs grow on, with its skin and its hair roots. Every
// setting that the simulator lists for them appears here by itself.
import {settings} from '#lab/settings.js'
import {Hint} from '@/components/app/hint'
import {Card, closePanel} from '@/components/app/panel'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {Note, Readings, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {crownPair} from '#lab/settings.js'
import {GrownRows, useGrown} from './grown'
import {ScalpFolds} from './scalp'
import {SquareHead, useSquare} from './square'

const head = (settings as Item[]).filter(s => s.group === 'head').map(s => s.key)

export const HeadPanel = ({className}: {className?: string}) => useSquare() ? <SquareHead className={className} /> : <LocHead className={className} />

function LocHead({className}: {className?: string}) {
  const grown = useGrown(), {seed, count} = useSettings(), pair = useCase(c => c.pair.join()), two = useLab(s => s.workspace === 'pair'), crop = useCase(c => !!c.settings.patch)
  return (
    <Card title="Head" onClose={closePanel} className={className}>
      {grown && <><Title>Person</Title><GrownRows on="head" /></>}
      <Title>Shape</Title>
      {head.map(key => <SettingRow key={key} name={key} />)}
      <ScalpFolds />
      <Title>Where to look</Title>
      <div className="grid gap-1.5">
        {!two && <Button variant="secondary" size="sm" onClick={() => void lab.call('isolate', !crop)} hint={crop ? 'The whole head comes back' : `Only ${pair?.replace(',', ' and ')} stay. They are worked out much faster.`}>{crop ? 'Show all locs again' : 'Hide all locs but the two chosen ones'}</Button>}
        <Button variant="secondary" size="sm" disabled={pair === (crownPair as string[]).join()} onClick={() => void lab.call('crownPair')} hint={`${(crownPair as string[]).join(' and ')} in the middle of the crown are shown in Two locs`} why="These two are chosen already">Choose the two locs at the crown</Button>
      </div>
      <Title>This head</Title>
      <Readings rows={[['Number of the head', <CopySeed key="seed" seed={Number(seed ?? 0)} />], ['Locs on the head', whole(Number(count ?? 0))]]} />
      <Note className="mt-2">The same number always gives the same head. Randomize picks a new one.</Note>
    </Card>
  )
}

function CopySeed({seed}: {seed: number}) {
  return <Hint text="Copies the number. With it and the same settings you get exactly this head again." side="top"><button type="button" className="tabular rounded-md px-1 underline decoration-line underline-offset-4 outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-label={`Copy the number ${seed}`} onClick={() => void lab.copy(String(seed), 'The number of this head is copied.')}>{seed}</button></Hint>
}
