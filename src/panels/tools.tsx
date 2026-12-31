// What the hand can do in this view, and the forces on the hair.
import type {ComponentType} from 'react'
import {Hand, Move3d, Rotate3d, Spline, type LucideProps} from 'lucide-react'
import {cn} from 'cn'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {SettingRow} from '@/components/app/setting-row'
import {force, mm, Note, Readings, Title, whole, type Reading} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {saveJson} from '@/state/files'
import {canPull, tied, viewOf} from '@/state/views'
import type {Tool} from '@/viewer/viewer'
import {handScalp, keysOf, locScalp, ScalpGroups, useLiving} from './scalp'

export interface ToolItem { tool: Tool; name: string; help: string; key?: string; icon: ComponentType<LucideProps> }
export const tools: ToolItem[] = [
  {tool: 'pull', name: 'Pull a loc', help: 'Drag any loc. Beside the hair, dragging turns the view.', key: 'P', icon: Hand},
  {tool: 'hair', name: 'Pull a hair', help: 'Press on one hair and drag it. Beside the hair, dragging turns the view.', key: 'H', icon: Spline},
  {tool: 'turn', name: 'Turn the head', help: 'Drag to nod or shake the head. The hair follows.', icon: Rotate3d},
  {tool: 'move', name: 'Move the head', help: 'Drag to move the head through the room.', icon: Move3d},
  // These two are offered by the test with crossing hairs.
  {tool: 'probe', name: 'Pull a test hair', help: 'Drag anywhere to move its tip.', icon: Spline},
  {tool: 'crossing', name: 'Pull the test strand', help: 'Drag anywhere to move its middle.', icon: Spline},
]
const byHand = new Set<Tool>(['turn', 'move'])

function Tiles({of, label}: {of: ToolItem[]; label: string}) {
  const tool = useLab(s => s.tool), workspace = useLab(s => s.workspace), settings = useSettings()
  return (
    <div className={cn('grid gap-1.5', of.length > 1 && 'grid-cols-2')} role="group" aria-label={label}>
      {of.map(({tool: id, name, icon: Icon}) => (
        <button key={id} type="button" aria-pressed={tool === id} disabled={!canPull(id, workspace, settings)} onClick={() => lab.setTool(tool === id ? 'look' : id)} className={cn('flex flex-col justify-center gap-1.5 rounded-2xl bg-muted px-3 text-left text-[13px] font-medium outline-none transition-colors',
          'hover:text-primary disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50', of.length > 1 ? 'h-16' : 'h-12 flex-row items-center justify-start gap-2.5')}>
          <Icon className="size-4.5 text-primary" strokeWidth={1.8} aria-hidden />{name}
        </button>
      ))}
    </div>
  )
}

export function ToolsPanel({className}: {className?: string}) {
  const settings = useSettings()
  const tool = useLab(s => s.tool), playing = useCase(c => c.playing), changed = useCase(c => c.changed || !c.staticPose), speed = useLab(s => s.speed)
  const workspace = useLab(s => s.workspace), all = viewOf(workspace).tools.map(t => tools.find(i => i.tool === t)!), pulls = all.filter(t => !byHand.has(t.tool)), head = all.filter(t => byHand.has(t.tool))
  const info = useCase(c => c.info), peaks = useCase(c => c.peaks) ?? {}, ticks = useCase(c => c.ticks) ?? 0, recorded = useCase(c => c.recorded) ?? 0, seed = useCase(c => c.settings.seed)
  const pair = useCase(c => c.pair) ?? [], living = useLiving(), contact = info?.clearance, now = (value: number | undefined, unit = 1, digits = 2) => value === undefined ? '–' : (value * unit).toFixed(digits)
  return (
    <Card title="Tools" onClose={closePanel} className={className}>
      <Tiles of={pulls} label="Pull" />
      <Note className="mt-1.5">{pulls.find(t => t.tool === tool)?.help ?? 'You can also click a loc and drag it, without a tool.'}{pulls.some(t => !canPull(t.tool, workspace, settings)) && ' ' + tied}</Note>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" disabled={!changed} onClick={() => void lab.act('Letting go of all pulls', 'releasePulls')}>Undo all pulls</Button>
        <Button variant="secondary" size="sm" disabled={!changed} onClick={() => void lab.act('Settling the hair', 'standStill')}>Back to rest</Button>
      </div>
      <LostHairs />

      <Title>Gravity</Title>
      <ToggleGroup value={[playing ? 'moving' : 'still']} onValueChange={([value]) => { if (value) void lab.call(value === 'moving' ? 'play' : 'pause') }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Motion">
        <ToggleGroupItem value="still" className="h-9 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">Still</ToggleGroupItem>
        <ToggleGroupItem value="moving" className="h-9 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">Moving</ToggleGroupItem>
      </ToggleGroup>
      <Note className="mt-1.5 mb-1">{playing ? speed < .97 ? `The hair moves. This computer runs it at ${Math.max(1, Math.round(speed * 100))}% of real speed.` : 'The hair moves, in real time.' : 'The hair holds its shape. Pulling still works.'}</Note>
      <SettingRow name="gravity" />
      <Button variant="secondary" size="sm" className="w-full" onClick={() => void lab.call('earth')}>Let it hang under Earth’s gravity</Button>

      <Folds holds={{[locScalp.title]: ['stiffness', 'damping', 'density', ...keysOf(locScalp)], [handScalp.title]: keysOf(handScalp)}}>
        <More title="What the pull does"><PullReadings /></More>
        {head.length > 0 && <More title="Turn or move the head">
          <Tiles of={head} label="The head" />
          <Note className="mt-1.5">{head.find(t => t.tool === tool)?.help ?? 'The hair swings along with the head.'}</Note>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => void lab.call('straighten')}>Head upright</Button>
            <Button variant="secondary" size="sm" onClick={() => void lab.call('straighten', true)}>Head to the middle</Button>
          </div>
        </More>}
        <More title={locScalp.title}>
          <SettingRow name="stiffness" /><SettingRow name="damping" /><SettingRow name="density" />
          <Note>These three are guesses. They have not been measured on real locs.</Note>
          {living && <div className="mt-3"><ScalpGroups fold={locScalp} /></div>}
        </More>
        {living && <More title={handScalp.title}><ScalpGroups fold={handScalp} /></More>}
        <More title="Two locs against each other">
          <div className="grid gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => void lab.act('Drawing the two locs apart', 'spread')}>Draw {pair.join(' and ')} apart</Button>
            <Button variant="secondary" size="sm" onClick={() => void lab.act('Letting the locs find room', 'settleContact')}>Push locs apart where they overlap</Button>
          </div>
          <Note className="mt-2">Drawing apart moves both locs 13 mm. It does not show that the part is free.</Note>
        </More>
        <More title="Readings">
          <Readings rows={[
            ['Closest two locs', contact?.gap == null ? 'over 2 mm' : `${now(contact.gap, 1, 3)} mm`],
            ['Deepest overlap', `${now(contact?.overlap, 1, 3)} mm`, `most ${now(peaks.overlap, 1, 3)}`],
            ['Into the skin', `${now(info?.maxSkinIntrusion, 1, 3)} mm`, `most ${now(peaks.skin, 1, 3)}`],
            ['Stretch of a loc', `${now(contact?.strain, 100, 3)}%`, `most ${now(peaks.strain, 100, 3)}%`],
            ['Drift of the roots', `${now(info?.maxDrift, 1, 4)} mm`],
            ['Average drop', mm(info?.meanDrop, 2)],
            ['Time in motion', `${(ticks / 90).toFixed(2)} s`],
          ]} />
          <Note className="mt-2">Locs may not pass through each other or the skin. Readings above 0.1 mm mean that the model did not fully keep them apart.</Note>
          <Button variant="secondary" size="sm" className="mt-2 w-full" disabled={!recorded} onClick={() => void lab.call('motionRecord').then(record => { if (record) saveJson('Motion-' + seed, record) })}>Save the last motion</Button>
          <Note className="mt-1.5">{recorded ? `${(recorded / 90).toFixed(1)} s recorded. ` : ''}A recording stops after 30 s of simulated time.</Note>
        </More>
      </Folds>
    </Card>
  )
}

// Hairs that a pull took for good. They stay away until somebody asks for them.
function LostHairs() {
  const lost = useCase(c => c.readings?.lost)
  if (!lost || !(lost.release + lost.break + lost.cut)) return null
  const all = ([['release', 'came out'], ['break', 'snapped'], ['cut', 'cut']] as const).filter(([kind]) => lost[kind]).map(([kind, how]) => `${whole(lost[kind])} ${how}`)
  return (
    <div className="mt-1.5 flex items-center gap-2 rounded-2xl bg-accent py-1.5 pr-1.5 pl-3 text-[13px] text-accent-foreground">
      <span className="flex-1">Hairs lost: {all.join(', ')}</span>
      <Button variant="secondary" size="sm" className="bg-card" onClick={() => void lab.act('Putting the hairs back', 'putAllBack')}>Put back</Button>
    </div>
  )
}

function PullReadings() {
  const r = useCase(c => c.readings), byHair = useLab(s => s.tool === 'hair')
  if (!r) return <Note>This case has a head that does not give way, so there is nothing to read.</Note>
  const hair = r.kind === 'hair' || (r.kind === 'none' && byHair), held = r.kind !== 'none', now = (text: string) => held ? text : '–'
  const rows: Reading[] = [
    ['Pull now', now(force(r.pullN))],
    ['Highest pull', r.peakN > 0 ? force(r.peakN) : '–'],
    ['Skin rises', now(mm(r.liftMm, 2))],
    ['Skin slides', now(mm(r.slideMm, 2))],
    ...(hair ? [
      ['Coil opened', now(mm(r.coilMm, 1))], ['Hair stretched', now(mm(r.stretchMm, 2))], ['Root moved up', now(mm(r.slipMm, 2))],
    ] as Reading[] : [
      ['Root of the loc turns', now(`${r.turnDeg.toFixed(1)}°`)], ['Hairs that hold', now(whole(r.hairs)), held ? `${whole(r.pulling)} tight` : undefined],
      ['Load on the tightest tenth', now(`${(100 * r.topTenthShare).toFixed(0)}%`)], ['Largest pull on one hair', now(force(r.largestN))],
      ['Slid through the fingers', now(mm(r.gripMm, 1))],
    ] as Reading[]),
  ]
  return (
    <>
      <Readings rows={rows} label="What the pull does" />
      <Note className="mt-2">The model works these out from published measurements and estimates. They were not checked on a person, and they do not tell what is safe.</Note>
    </>
  )
}
