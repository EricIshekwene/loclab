// The head that the locs grow on, with its skin and its hair roots. Every
// setting that the simulator lists for them appears here by itself.
import {settings} from '#lab/settings.js'
import {Card, closePanel} from '@/components/app/panel'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {Title} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab} from '@/state/lab'
import {crownPair} from '#lab/settings.js'
import {GrownRows, useGrown} from './grown'
import {HeadNumber} from './head-number'
import {ScalpFolds} from './scalp'
import {SquareHead, useSquare} from './square'

const head = (settings as Item[]).filter(s => s.group === 'head').map(s => s.key)

export const HeadPanel = ({className}: {className?: string}) => useSquare() ? <SquareHead className={className} /> : <LocHead className={className} />

function LocHead({className}: {className?: string}) {
  const grown = useGrown(), pair = useCase(c => c.pair.join()), two = useLab(s => s.workspace === 'pair'), crop = useCase(c => !!c.settings.patch)
  return (
    <Card title="Head" onClose={closePanel} className={className}>
      {grown && <><Title>Person</Title><GrownRows on="head" /></>}
      <Title>Shape</Title>
      {head.map(key => <SettingRow key={key} name={key} />)}
      <ScalpFolds />
      <Title>Where to look</Title>
      <div className="grid gap-1.5">
        {!two && <Button variant="secondary" size="sm" onClick={() => void lab.call('isolate', !crop)} hint={crop ? 'The whole head comes back' : `Only ${pair?.replace(',', ' and ')} stay, on a piece of scalp and without the head. They are worked out much faster.`}>{crop ? 'Show the whole head again' : 'Show only the two chosen locs'}</Button>}
        <Button variant="secondary" size="sm" disabled={pair === (crownPair as string[]).join()} onClick={() => void lab.call('crownPair')} hint={`${(crownPair as string[]).join(' and ')} in the middle of the crown are shown in Two locs`} why="These two are chosen already">Choose the two locs at the crown</Button>
      </div>
      <Title>This head</Title>
      <HeadNumber />
    </Card>
  )
}
