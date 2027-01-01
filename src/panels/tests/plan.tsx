// Twelve trials in one go. Six are there to tune with. The other six stay
// closed until the end, so that nothing gets tuned to them by accident.
import {useState} from 'react'
import {CircleCheck, EyeOff} from 'lucide-react'
import {cn} from 'cn'
import {splitFor} from '#lab/design.js'
import {lockable, patterns, stages} from '#lab/settings.js'
import {Ask} from '@/components/app/ask'
import {Hint} from '@/components/app/hint'
import {Folds, More} from '@/components/app/panel'
import {Note, Readings, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {Label} from '@/components/ui/label'
import {RadioGroup, RadioGroupItem} from '@/components/ui/radio-group'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import type {Plan, PlanCase, Settings} from '@/sim/protocol'

const scopes: [value: string, name: string, help: string][] = [
  ['unlocked', 'Everything that is not locked', 'Each trial is another head with other values'],
  ['seeds', 'Only the head', 'Twelve other heads with exactly these settings'],
  ['growth', 'Only the growth', 'This head, with other hairs resting and other speeds'],
]
const place = (s: Settings) => Number(s.count) === 0 ? '' : `${whole(Number(s.count))} locs, ${String(patterns[Number(s.pattern)]).toLowerCase()}`
const source = ({input, scope, locked}: Plan) => `head ${input.seed}, day ${whole(Number(input.ageDays))}, ${place(input)}, ${input.diameter} mm thick${scope === 'growth' ? `, growth ${input.productionKey}` : ''}, ${locked} locked`

// Why trials of the growth would all look the same, if they would.
function noVariety(s: Settings) {
  if (!s.arealRoots) return 'This older case has no single hairs. Start a new head first.'
  if (!Number(s.ageDays)) return 'On day 0 nothing has grown yet, so all twelve look the same. Move the time first.'
  if (Number(s.idlePct) === 100) return 'All hairs are resting, so nothing will grow.'
  if (!Number(s.hairSpreadPct) && !Number(s.idlePct)) return 'All hairs grow alike. Allow resting hairs or a difference between hairs in the Growth card.'
  return ''
}

export function PlanPage() {
  const scope = useCase(c => c.scope) ?? 'unlocked', plan = useCase(c => c.plan) ?? null, locks = useCase(c => c.locks.length) ?? 0, settings = useSettings(), baseline = useCase(c => c.baseline), workspace = useLab(s => s.workspace)
  const [asking, setAsking] = useState<{index: number; why: string[]} | null>(null), [replacing, setReplacing] = useState(false)
  const label = (t: PlanCase, p = plan!) => (p.scope === 'growth' ? 'growth ' : 'head ') + t.name
  const opened = plan?.cases.filter(t => t.split === 'evaluation' && t.opened).length ?? 0, dull = scope === 'growth' ? noVariety(settings) : ''

  const make = () => void lab.act('Making twelve trials', 'buildPlan', scope)
  const save = async () => {
    const record = await lab.call('studyRecord')
    if (record) saveJson(`LocLab-study-${record.input.seed}-${record.scope}-${record.scope === 'growth' ? 'B' + record.block : 'R' + (record.round || 0)}-${workspace}`, record)
  }
  // What opens: the trial, with what it doesn't share with the others.
  const opens = (t: PlanCase, p = plan!) => p.scope === 'growth' ? `growth ${t.name} of head ${p.input.seed}, day ${whole(Number(p.input.ageDays))}, ${place(p.input)}` : `head ${t.name}, ${String(stages[t.stage]).toLowerCase()}, ${whole(t.count)} locs${p.scope === 'seeds' ? `, day ${whole(Number(p.input.ageDays))}` : ''}`
  const go = (index: number) => void lab.offer(`This is ${label(plan!.cases[index])}. It starts upright, with nothing pulled.`, lab.act(`Opening ${label(plan!.cases[index])}`, 'openTrial', index))
  const open = async (index: number) => {
    const why = await lab.call('trialWarnings', index) as string[] | undefined
    if (why?.length) setAsking({index, why}); else if (why) go(index)
  }
  const wanted = asking && plan?.cases[asking.index]

  return <>
    <Title>What changes from trial to trial</Title>
    <RadioGroup value={scope} onValueChange={value => void lab.call('setScope', value)} className="gap-1.5" aria-label="What changes from trial to trial">
      {scopes.map(([value, name, help]) => (
        <Label key={value} data-hint="beside" className={cn('flex items-start gap-3 rounded-2xl bg-muted px-3 py-2.5 font-normal', scope === value && 'bg-accent text-accent-foreground')}>
          <RadioGroupItem value={value} className="mt-0.5 bg-card" />
          <span className="grid gap-0.5"><span className="text-sm font-medium">{name}</span><span className={cn('text-xs leading-snug', scope !== value && 'text-muted-foreground')}>{help}</span></span>
        </Label>
      ))}
    </RadioGroup>
    {scope === 'unlocked' && <div className="mt-2 flex items-center gap-1.5">
      <span className="tabular flex-1 text-xs text-muted-foreground">{locks} of {lockable.length} settings locked</span>
      <Button variant="secondary" size="xs" onClick={() => void lab.call('lockAll', true)} hint="Then only the head itself changes from trial to trial">Lock all</Button>
      <Button variant="secondary" size="xs" onClick={() => void lab.call('lockAll', false)} hint="Then every setting changes from trial to trial">Unlock all</Button>
    </div>}
    {dull && <Note className="mt-2">{dull}</Note>}
    <Button className="mt-3 w-full" variant={plan && !plan.stale ? 'secondary' : 'default'} disabled={scope === 'growth' && !settings.arealRoots} onClick={() => plan ? setReplacing(true) : make()} hint="Twelve heads drawn by chance, after the choice above" why="This older case has no single hairs">{plan ? 'Make twelve new trials' : 'Make twelve trials'}</Button>

    {plan && <>
      {plan.stale && <Note className="mt-3 rounded-2xl bg-muted px-3 py-2.5">These trials were made from {source(plan)}. The case on screen is different now.</Note>}
      {plan.legacyHistory && <Note className="mt-2">This older file doesn’t say which trials were opened before.</Note>}
      {(['development', 'evaluation'] as const).map(split => (
        <section key={split} aria-label={split === 'development' ? 'To tune with' : 'For the final check'}>
          <Title>{split === 'development' ? 'To tune with' : 'For the final check'}</Title>
          {split === 'evaluation' && <Note className="mb-2">Leave these closed while you tune. {opened ? `${opened} of 6 opened so far.` : 'None opened so far.'}</Note>}
          <ul className="grid grid-cols-2 gap-1.5">
            {plan.cases.map((t, i) => t.split === split && <li key={t.name}><Trial t={t} name={label(t)} growth={plan.scope === 'growth'} open={() => void open(i)} /></li>)}
          </ul>
        </section>
      ))}
      <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => void save()} hint="A file with all twelve, and which of them were opened">Save these trials</Button>
    </>}

    <Title>Compare with one fixed case</Title>
    <div className="grid grid-cols-2 gap-1.5">
      <Button variant="secondary" size="sm" onClick={() => void lab.keepBaseline()} hint="Remembers the case on screen, to compare others with it">Keep this case</Button>
      <Button variant="secondary" size="sm" disabled={!baseline} onClick={() => void lab.changeOver()} hint="Brings the kept case on screen, and keeps the one that is there now" why="Keep a case first">Change over</Button>
    </div>
    <Note className="mt-1.5">{baseline ? 'Change over swaps the case on screen with the kept one, and back again.' : 'Keep a case, change something, then change over to see both in turn.'} It stays until this page is closed.</Note>

    <Folds>
      <More title="The case on screen" about="Its head, its day and what is locked"><Now /></More>
    </Folds>

    <Ask open={replacing} title="Replace the twelve trials?" yes="Replace" onYes={make} onClose={() => setReplacing(false)} also={{name: 'Save, then replace', run: () => void save().then(make)}}>
      <p>The new ones start from the case on screen. The old ones are gone unless you save them.</p>
    </Ask>
    <Ask open={!!asking} title={asking?.why.includes('reserved') ? 'Open a trial of the final check?' : 'Open this trial?'} yes="Open it" onYes={() => go(asking!.index)} onClose={() => setAsking(null)}>
      {asking?.why.includes('reserved') && wanted && <p>You have not looked at {label(wanted)} yet. Once it is open, it no longer counts as unseen. Open it when you have finished tuning.</p>}
      {asking?.why.includes('settings') && plan && wanted && <p>The case on screen is different from the one that these trials were made from. It makes room for {opens(wanted)}, with {plan.scope === 'unlocked' ? 'its own values and ' : ''}the locks of these trials. Undo brings it back.</p>}
      {asking?.why.includes('support') && <p>This older file doesn’t say how the locs were held. They will be {workspace === 'pair' ? 'two locs on their own.' : 'locs of a full head.'}</p>}
    </Ask>
  </>
}

function Now() {
  const settings = useSettings(), pair = useCase(c => c.pair) ?? [], own = useCase(c => Object.keys(c.edits).length) ?? 0, locks = useCase(c => c.locks.length) ?? 0, two = useLab(s => s.workspace === 'pair'), seed = Number(settings.seed ?? 0)
  return <>
    <Readings label="The case on screen" rows={[
      ['Head', String(seed), splitFor(seed) === 'evaluation' ? 'for the final check' : 'to tune with'],
      ['Day', whole(Number(settings.ageDays ?? 0))],
      ['Stage', String(stages[Number(settings.stage ?? 0)])],
      [two ? 'Locs on the whole head' : 'Locs on the head', whole(Number(settings.count ?? 0))],
      ['Chosen locs', pair.join(' and ')],
      ['Locs with their own values', whole(own)],
      ['Locked settings', `${locks} of ${lockable.length}`],
    ]} />
    <Note className="mt-2">Trials of one head show what chance does. Other heads and measurements on real hair are needed to know whether the model is right.</Note>
  </>
}

function Trial({t, name, growth, open}: {t: PlanCase; name: string; growth: boolean; open(): void}) {
  const hidden = t.split === 'evaluation' && !t.opened
  const state = t.current ? 'On screen' : t.opened ? 'Opened' : hidden || growth ? 'Not opened' : ''
  return (
    <Hint text={t.current ? 'This trial is on screen' : hidden ? 'Kept for the final check. It asks once more before it opens.' : 'Brings this trial on screen'} side="top"><button type="button" aria-pressed={t.current} onClick={open} aria-label={`${name[0].toUpperCase()}${name.slice(1)}${state ? ', ' + state.toLowerCase() : ''}`}
      className="flex h-full w-full items-start gap-1 rounded-2xl bg-muted px-3 py-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50">
      <span className="grid min-w-0 flex-1">
        <span className="tabular truncate text-sm font-medium">{growth ? 'Growth ' : ''}{t.name}</span>
        <span className="truncate text-[11px] text-muted-foreground">{t.current || growth ? state : `${stages[t.stage]}, ${t.count} locs`}</span>
      </span>
      {hidden ? <EyeOff className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden /> : t.opened && <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />}
    </button></Hint>
  )
}
