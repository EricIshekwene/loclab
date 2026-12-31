// The head that the locs grow on. Every setting that the simulator lists for
// the head or the scalp appears here by itself.
import {settings} from '#lab/settings.js'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {Note, Readings, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {crownPair} from '#lab/settings.js'

const inGroup = (group: string) => (settings as Item[]).filter(s => s.group === group).map(s => s.key)
const head = inGroup('head'), scalp = inGroup('scalp')

export function HeadPanel({className}: {className?: string}) {
  const {seed, count} = useSettings(), pair = useCase(c => c.pair.join()), two = useLab(s => s.workspace === 'pair'), crop = useCase(c => !!c.settings.patch)
  return (
    <Card title="Head" onClose={closePanel} className={className}>
      <Title>Shape</Title>
      {head.map(key => <SettingRow key={key} name={key} />)}
      {scalp.length > 0 && <Folds><More title="Scalp">{scalp.map(key => <SettingRow key={key} name={key} />)}</More></Folds>}
      <Title>Where to look</Title>
      <div className="grid gap-1.5">
        {!two && <Button variant="secondary" size="sm" onClick={() => void lab.call('isolate', !crop)}>{crop ? 'Show all locs again' : 'Hide all locs but the two chosen ones'}</Button>}
        <Button variant="secondary" size="sm" disabled={pair === (crownPair as string[]).join()} onClick={() => void lab.call('crownPair')}>Choose the two locs at the crown</Button>
      </div>
      <Title>This head</Title>
      <Readings rows={[['Number of the head', <CopySeed key="seed" seed={Number(seed ?? 0)} />], ['Locs on the head', whole(Number(count ?? 0))]]} />
      <Note className="mt-2">The same number always gives the same head. Randomize picks a new one.</Note>
    </Card>
  )
}

function CopySeed({seed}: {seed: number}) {
  return <button type="button" className="tabular rounded-md px-1 underline decoration-line underline-offset-4 outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-label={`Copy the number ${seed}`} onClick={() => void lab.copy(String(seed), 'The number of this head is copied.')}>{seed}</button>
}
