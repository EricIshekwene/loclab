// What the locs look like on day 0.
import type {ReactNode} from 'react'
import {cn} from 'cn'
import {patterns, settings, stageDiameters, stageLengths, stages} from '#lab/settings.js'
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
const stageHints = ['Fresh locs that have not locked yet', 'The first knots form and the locs swell', 'Most of each loc has locked and they start to hang', 'Firm and locked from the root to the tip', 'Years old, long and heavy']
  .map((text, i) => `${text}. ${(stageLengths as number[])[i]} mm long, ${(stageDiameters as number[])[i]} mm thick.`)
const patternHints = ['The lines across meet, like tiles.', 'Every second column is moved on, like bricks, so the lines across do not meet.', 'Sections of different size, as when hair is parted by eye.', 'Every loc gets the same number of hairs, so its section is larger where the hair is thin.']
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
        <Button variant="outline" size="sm" className="bg-card" onClick={() => void lab.startOver()} hint="Back to the very first head of LocLab. You can undo it.">Reset everything</Button>
      </div>
    </Card>
  )
}

function Parting({children}: {children?: ReactNode}) {
  const pattern = Number(useSetting('pattern') ?? 0)
  return (
    <More title="Parting" about="How the scalp is parted into squares, one for each loc">
      <div data-setting="pattern" className="mb-1 flex items-center"><span className="flex-1 text-sm">Pattern</span><LockButton name="pattern" label="Pattern" /></div>
      <ToggleGroup value={[String(pattern)]} onValueChange={([value]) => { if (value) void lab.apply({pattern: Number(value)}) }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Parting pattern">
        {(patterns as string[]).map((name, i) => <ToggleGroupItem key={name} value={String(i)} hint={patternHints[i]} className="h-8 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{name}</ToggleGroupItem>)}
      </ToggleGroup>
      <p className={cn('mt-2 text-xs text-muted-foreground')}>Another pattern parts the scalp again, so values of single locs are lost.</p>
      {children}
    </More>
  )
}

// New parts can give a head more or fewer locs than it has started with.
function LocsToday() {
  const today = useCase(c => c.sections.length), start = useCase(c => Number(c.settings.count)), busy = useLab(s => !!s.making)
  return !busy && today && today !== start ? <p className="mb-2 text-xs text-muted-foreground"><b className="tabular font-medium text-foreground">{today} locs today</b>, because of new parts. The head started with {start}.</p> : null
}

// Locs that grow from day 0, hair by hair.
function GrownHair() {
  const pair = useLab(s => s.workspace === 'pair')
  return <>
    <GrownRows on="hair" />
    {!pair && <><SettingRow name="count" /><LocsToday /></>}
    <Folds holds={{...grownFolds('hair'), ...lies, Parting: ['pattern', 'scatter']}}><GrownMore on="hair" /><HowTheyLie /><Parting><SettingRow name="scatter" /></Parting></Folds>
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
        <Button variant="secondary" size="sm" className="mb-2 w-full" onClick={() => void lab.act('Drawing new lengths', 'redrawLengths')} hint="Gives every loc another length by chance. All else stays.">Draw new lengths</Button>
        {vary.map(key => <SettingRow key={key} name={key} />)}
      </More>
      <Parting />
      <More title="Roots and surface" about="Hairs in groups at the root, and an uneven surface">
        <SwitchRow setting="coherentRoots" name="Loose hair gathers in groups" help="Hairs near each other bend together at the root" on={roots} disabled={!rooted} set={on => void lab.apply({coherentRoots: on})} />
        <SwitchRow setting="organicShaft" name="Irregular winding" help="The surface winds unevenly, as on real locs" on={organic} set={on => void lab.apply({organicShaft: on})} />
      </More>
    </Folds>
  </>
}
