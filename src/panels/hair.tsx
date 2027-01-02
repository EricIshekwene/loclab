// What the locs look like on day 0.
import type {ReactNode} from 'react'
import {cn} from 'cn'
import {unparted} from '#lab/grid.js'
import {bounds, patterns, settings, stageDiameters, stageLengths, stages} from '#lab/settings.js'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {StageMark} from '@/components/app/marks'
import {LockButton, SettingRow, type Item} from '@/components/app/setting-row'
import {SwitchRow} from '@/components/app/switch-row'
import {GrownMore, GrownRows, GrownSwitch, HowTheyLie, grownFolds, lies, useGrown} from './grown'
import {SquareHair, useSquare} from './square'
import {Button} from '@/components/ui/button'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab, useSetting} from '@/state/lab'

// What the names of the stages and the partings mean.
const stageHints = ['Fresh locs that have not locked yet', 'The first knots form and the locs swell', 'Mostly locked, and starting to hang', 'Firm and locked from the root to the tip', 'Years old, long and heavy']
  .map((text, i) => `${text}. ${(stageLengths as number[])[i]} mm long, ${(stageDiameters as number[])[i]} mm thick.`)
const patternHints = ['The lines across meet, like tiles.', 'Every second column is shifted, like bricks.', 'Sections of different sizes, parted by eye.', 'Every loc gets the same number of hairs.', 'No parts. Pieces differ much in size.']
const vary = (settings as Item[]).filter(s => s.group === 'vary').map(s => s.key)

export const HairPanel = ({className}: {className?: string}) => useSquare() ? <SquareHair className={className} /> : <LocHair className={className} />

function LocHair({className}: {className?: string}) {
  const grown = useGrown(), together = useLab(s => s.together)
  return (
    <Card title="Hair" onClose={closePanel} className={className}>
      <GrownSwitch />
      {grown ? <GrownHair /> : <ShapedHair />}
      <div className="mt-3 grid gap-2 border-t border-line pt-3">
        <SwitchRow name="Apply changes together" help="Collect several changes and make the hair once" on={together} set={on => lab.collect(on)} />
        <Button variant="outline" size="sm" className="bg-card" onClick={() => void lab.startOver()} hint="Back to the very first head. You can undo it.">Reset everything</Button>
      </div>
    </Card>
  )
}

// The older locs always stand in parts.
function Parting({own = false, children}: {own?: boolean; children?: ReactNode}) {
  const pattern = Number(useSetting('pattern') ?? 0), [, last] = bounds('pattern', own)
  return (
    <More title="Parting" about="How the scalp is parted into squares">
      <div data-setting="pattern" className="mb-1 flex items-center"><span className="flex-1 text-sm">Pattern</span><LockButton name="pattern" label="Pattern" /></div>
      <ToggleGroup value={[String(pattern)]} onValueChange={([value]) => { if (value) void lab.apply({pattern: Number(value)}) }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Parting pattern">
        {(patterns as string[]).slice(0, last + 1).map((name, i) => <ToggleGroupItem key={name} value={String(i)} hint={patternHints[i]} className="h-8 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{name}</ToggleGroupItem>)}
      </ToggleGroup>
      <p className={cn('mt-2 text-xs text-muted-foreground')}>Another pattern makes new locs. Values set for single locs are lost then.</p>
      {children}
    </More>
  )
}

// Where there are no parts, none can be irregular.
const Stray = () => Number(useSetting('pattern')) === unparted ? null : <SettingRow name="hair.partStray" />

// Where clippers keep the hair short, their length asks for a value.
const ShortHair = () => <><SettingRow name="hair.area" />{Number(useSetting('hair.area')) > 0 && <SettingRow name="hair.restMm" />}</>

// New parts can give a head more or fewer locs than it has started with, and where the hair is kept short there are none.
function LocsToday() {
  const today = useCase(c => c.sections.length), short = useCase(c => c.short) ?? 0, start = useCase(c => Number(c.settings.count)), busy = useLab(s => !!s.making)
  if (busy || !today || today === start && !short) return null
  return <p className="mb-2 text-xs text-muted-foreground"><b className="tabular font-medium text-foreground">{today - short} locs today</b>{today !== start && `, because of new parts. The head started with ${start}`}{short > 0 && `${today !== start ? '. On' : '. On the other'} ${short} sections the hair is kept short`}.</p>
}

// Locs that grow from day 0, hair by hair.
function GrownHair() {
  const pair = useLab(s => s.workspace === 'pair')
  return <>
    <GrownRows on="hair" />
    {!pair && <><SettingRow name="count" /><LocsToday /></>}
    <Folds holds={{...grownFolds('hair'), ...lies, Parting: ['pattern', 'hair.partStray', 'hair.area', 'hair.restMm', 'scatter']}}><GrownMore on="hair" /><HowTheyLie /><Parting own><Stray /><ShortHair /><SettingRow name="scatter" /></Parting></Folds>
  </>
}

// Locs that are given a shape, with hairs on their surface.
function ShapedHair() {
  const stage = Number(useSetting('stage') ?? 3), organic = !!useSetting('organicShaft'), roots = !!useSetting('coherentRoots')
  const pair = useLab(s => s.workspace === 'pair'), rooted = useCase(c => !!c.settings.arealRoots)
  return <>
    <div className="mb-1 flex items-center"><h3 className="flex-1 text-sm font-medium">Stage</h3><LockButton name="stage" label="Stage" /></div>
    <ToggleGroup value={[String(stage)]} onValueChange={([value]) => { if (value) void lab.apply({stage: Number(value)}) }} className="mb-2 w-full gap-1.5" aria-label="Stage of the locs">
      {(stages as string[]).map((name, i) => (
        <ToggleGroupItem key={name} value={String(i)} hint={stageHints[i]} className="grid h-20 flex-1 content-center justify-items-center gap-1 rounded-2xl bg-muted px-0 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50">
          <StageMark stage={i} className="h-10" style={{height: 40, width: 20}} />{name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
    <SettingRow name="length" />
    <SettingRow name="diameter" />
    {!pair && <SettingRow name="count" />}
    <SettingRow name="growth" />
    <Folds holds={{'How the locs differ': vary, Parting: ['pattern'], 'Roots and surface': ['coherentRoots', 'organicShaft']}}>
      <More title="How the locs differ">
        <Button variant="secondary" size="sm" className="mb-2 w-full" onClick={() => void lab.act('Drawing new lengths', 'redrawLengths')} hint="Gives every loc another length by chance">Draw new lengths</Button>
        {vary.map(key => <SettingRow key={key} name={key} />)}
      </More>
      <Parting />
      <More title="Roots and surface" about="Groups of root hairs, and an uneven surface">
        <SwitchRow setting="coherentRoots" name="Loose hair gathers in groups" help="Hairs near each other bend together at the root" on={roots} disabled={!rooted} set={on => void lab.apply({coherentRoots: on})} />
        <SwitchRow setting="organicShaft" name="Irregular winding" help="The surface winds unevenly, as on real locs" on={organic} set={on => void lab.apply({organicShaft: on})} />
      </More>
    </Folds>
  </>
}
