// What the hand can do in this view, and the forces on the hair.
import type {ComponentType} from 'react'
import {Hand, Move3d, Rotate3d, Scissors, Spline, type LucideProps} from 'lucide-react'
import {cn} from 'cn'
import {Hint} from '@/components/app/hint'
import {Card, closePanel, Folds, makeRoom, More} from '@/components/app/panel'
import {SettingRow} from '@/components/app/setting-row'
import {SwitchRow} from '@/components/app/switch-row'
import {force, mm, Note, Readings, Title, whole, type Reading} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {saveMotion} from '@/state/files'
import {hairName} from '@/state/names'
import {canPull, tied, viewOf} from '@/state/views'
import type {Tool} from '@/viewer/viewer'
import {OneHair} from './loc'
import {handScalp, keysOf, locScalp, ScalpGroups, useLiving} from './scalp'
import {useSquare} from './square'

// `word` stands under the icon where there is no room for the name.
export interface ToolItem { tool: Tool; name: string; word: string; help: string; key?: string; icon: ComponentType<LucideProps> }
export const tools: ToolItem[] = [
  {tool: 'pull', name: 'Pull a loc', word: 'Pull loc', help: 'Drag any loc. Beside the hair, dragging turns the view.', key: 'P', icon: Hand},
  {tool: 'hair', name: 'Pull a hair', word: 'Pull hair', help: 'Press on one hair and drag it. Beside the hair, dragging turns the view.', key: 'H', icon: Spline},
  {tool: 'cut', name: 'Cut a loc', word: 'Cut loc', help: 'Tap a loc where it should be cut. Dragging turns the view.', key: 'C', icon: Scissors},
  {tool: 'turn', name: 'Turn the head', word: 'Turn head', help: 'Drag to nod or shake the head.', icon: Rotate3d},
  {tool: 'move', name: 'Move the head', word: 'Move head', help: 'Drag to move the head through the room.', icon: Move3d},
  // These two are offered by the test with crossing hairs.
  {tool: 'probe', name: 'Pull a test hair', word: 'Pull hair', help: 'Drag anywhere to move its tip.', icon: Spline},
  {tool: 'crossing', name: 'Pull the test strand', word: 'Pull strand', help: 'Drag anywhere to move its middle.', icon: Spline},
]
const byHand = new Set<Tool>(['turn', 'move'])

function Tiles({of, label}: {of: ToolItem[]; label: string}) {
  const tool = useLab(s => s.tool), workspace = useLab(s => s.workspace), settings = useSettings()
  return (
    <div className={cn('grid gap-1.5', of.length > 2 ? 'grid-cols-3' : of.length > 1 && 'grid-cols-2')} role="group" aria-label={label}>
      {of.map(({tool: id, name, help, key, icon: Icon}) => { const can = canPull(id, workspace, settings); return (
        <Hint key={id} text={can ? help : tied} keys={can ? key : undefined} side="top"><button type="button" aria-pressed={tool === id} aria-disabled={!can} onClick={() => { if (!can) return; lab.setTool(tool === id ? 'look' : id); if (tool !== id) makeRoom() }} className={cn('flex flex-col justify-center gap-1.5 rounded-2xl bg-muted px-2.5 text-left text-[13px] font-medium outline-none transition-colors',
          'hover:text-primary aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50', of.length > 1 ? 'h-16' : 'h-12 flex-row items-center justify-start gap-2.5')}>
          <Icon className="size-4.5 text-primary" strokeWidth={1.8} aria-hidden />{name}
        </button></Hint>
      ) })}
    </div>
  )
}

export const ToolsPanel = ({className}: {className?: string}) => useSquare() ? <SquareTools className={className} /> : <LocTools className={className} />

// What the hand can take hold of, and how to undo it.
function Pulls({of}: {of: ToolItem[]}) {
  const tool = useLab(s => s.tool), workspace = useLab(s => s.workspace), settings = useSettings(), changed = useCase(c => c.changed || !c.staticPose), out = useCase(c => !!(c.readings?.lost?.release || c.readings?.lost?.break)), physics = useLab(s => s.physics)
  const free = tool === 'turn' ? 'A drag turns the head now.' : tool === 'move' ? 'A drag moves the head now.' : 'A drag turns the view now. ' + (physics ? 'Choose above what the hand does.' : 'Choose what it should do. Pulling switches real physics on.')
  return <>
    <Tiles of={of} label={of.length > 1 ? 'Pull or cut' : 'Pull'} />
    <Note className="mt-1.5">{of.find(t => t.tool === tool)?.help ?? free}{of.some(t => !canPull(t.tool, workspace, settings)) && ' ' + tied}</Note>
    <Button variant="secondary" size="sm" className="mt-2 w-full" disabled={!changed && !out} onClick={() => void lab.act('Letting go of all pulls', 'releasePulls')} hint="Everything hangs as before the first pull. Hairs that came out today are back. Cut ones stay cut." why="Nothing has been pulled yet">Undo all pulls</Button>
    <LostHairs />
  </>
}

// After a pull nobody should have to weigh four buttons against each other. So one way back stands above, and these two apart from it.
function WaysBack() {
  const changed = useCase(c => c.changed || !c.staticPose)
  return (
    <More title="Other ways back" about="Stop the motion, or let the hair fall">
      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" disabled={!changed} onClick={() => void lab.act('Settling the hair', 'standStill')} hint="Locs hang still again, under normal gravity" why="The hair hangs at rest already">Back to rest</Button>
        <Button variant="secondary" size="sm" onClick={() => void lab.hang()} hint="Switches on normal gravity and real physics">Let the hair hang</Button>
      </div>
      <Note className="mt-2">Both leave lost hairs out. “Undo all pulls” above brings back those that came out or snapped today.</Note>
    </More>
  )
}

// The same switch as the round button beside the time track.
function Physics() {
  const on = useLab(s => s.physics), speed = useLab(s => s.speed)
  const told = !on ? 'Switch it on to pull the hair.' : speed < .97 ? `Runs at ${Math.max(1, Math.round(speed * 100))}% of real speed on this computer.` : 'The hair moves in real time.'
  return <>
    <SwitchRow name="Real physics" help={told} on={on} set={value => void lab.physics(value)} />
    <SettingRow name="gravity" />
  </>
}

function Recording() {
  const recorded = useCase(c => c.recorded) ?? 0
  return <>
    <Button variant="secondary" size="sm" className="w-full" disabled={!recorded} onClick={() => void saveMotion()} hint="A file with every step of the motion" why="Nothing has moved yet">Save the last motion</Button>
    <Note className="mt-1.5">{recorded ? `${(recorded / 90).toFixed(1)} s recorded. ` : ''}A recording stops after 30 s of simulated time.</Note>
  </>
}

// Single hairs on a square of skin. The numbers of the pull are what one looks for here.
function SquareTools({className}: {className?: string}) {
  const living = useLiving()
  return (
    <Card title="Tools" onClose={closePanel} className={className}>
      <Pulls of={tools.filter(t => viewOf('scalp').tools.includes(t.tool))} />
      <Title>What the pull does</Title>
      <PullReadings />
      <Folds holds={{'Real physics': ['gravity'], [handScalp.title]: keysOf(handScalp)}}>
        <More title="One single hair" about="Pick one hair to pull, pluck or cut"><OneHair /></More>
        <WaysBack />
        <More title="Real physics" about="Switch it on and off, and set gravity"><Physics /><Note className="mt-2">Hairs that stand in the skin keep their shape. Gravity acts on the hair in your hand and on hairs that are out.</Note></More>
        {living && <More title={handScalp.title}><ScalpGroups fold={handScalp} /></More>}
        <More title="Recording" about="Save what has moved as a file"><Recording /></More>
      </Folds>
    </Card>
  )
}

function LocTools({className}: {className?: string}) {
  const tool = useLab(s => s.tool), all = viewOf(useLab(s => s.workspace)).tools.map(t => tools.find(i => i.tool === t)!), pulls = all.filter(t => !byHand.has(t.tool)), head = all.filter(t => byHand.has(t.tool))
  const info = useCase(c => c.info), peaks = useCase(c => c.peaks) ?? {}, ticks = useCase(c => c.ticks) ?? 0
  const pair = useCase(c => c.pair) ?? [], living = useLiving(), contact = info?.clearance, now = (value: number | undefined, unit = 1, digits = 2) => value === undefined ? '–' : (value * unit).toFixed(digits)
  return (
    <Card title="Tools" onClose={closePanel} className={className}>
      <Pulls of={pulls} />
      <div className="mt-3 border-t border-line pt-3"><Physics /></div>
      <Folds holds={{[locScalp.title]: ['stiffness', 'damping', 'density', ...keysOf(locScalp)], [handScalp.title]: keysOf(handScalp)}}>
        <More title="What the pull does" about="How hard you pull, and what gives way"><PullReadings /></More>
        <WaysBack />
        {head.length > 0 && <More title="Turn or move the head" about="The head follows your hand, the hair swings">
          <Tiles of={head} label="The head" />
          <Note className="mt-1.5">{head.find(t => t.tool === tool)?.help ?? 'The hair swings along with the head.'}</Note>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => void lab.upright()} hint="Takes back every turn of the head" keys="R">Head upright</Button>
            <Button variant="secondary" size="sm" onClick={() => void lab.upright(true)} hint="Upright, and back to where it stood at first">Head to the middle</Button>
          </div>
        </More>}
        <More title={locScalp.title}>
          <SettingRow name="stiffness" /><SettingRow name="damping" /><SettingRow name="density" />
          {living && <div className="mt-3"><ScalpGroups fold={locScalp} /></div>}
        </More>
        {living && <More title={handScalp.title}><ScalpGroups fold={handScalp} /></More>}
        <More title="Two locs against each other" about="Draw them apart, or end an overlap">
          <div className="grid gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => void lab.act('Drawing the two locs apart', 'spread')} hint="Moves both apart, to look between them">Draw {pair.join(' and ')} apart</Button>
            <Button variant="secondary" size="sm" onClick={() => void lab.makeRoom()} hint="Moves overlapping locs until they only touch">Push locs apart where they overlap</Button>
          </div>
          <Note className="mt-2">Drawing apart moves both locs 13 mm. It does not show that the part is free.</Note>
        </More>
        <More title="Readings" about="How close the locs are to each other">
          <Readings rows={[
            ['Closest two locs', contact?.gap == null ? 'over 2 mm' : `${now(contact.gap, 1, 3)} mm`],
            ['Deepest overlap', `${now(contact?.overlap, 1, 3)} mm`, `most ${now(peaks.overlap, 1, 3)}`],
            ['Into the skin', `${now(info?.maxSkinIntrusion, 1, 3)} mm`, `most ${now(peaks.skin, 1, 3)}`],
            ['Stretch of a loc', `${now(contact?.strain, 100, 3)}%`, `most ${now(peaks.strain, 100, 3)}%`],
            ['Drift of the roots', `${now(info?.maxDrift, 1, 4)} mm`],
            ['Average drop', mm(info?.meanDrop, 2)],
            ['Time in motion', `${(ticks / 90).toFixed(2)} s`],
          ]} />
          <Note className="mt-2 mb-2">Locs may not pass through each other or the skin. Readings above 0.1 mm mean that the model did not fully keep them apart.</Note>
          <Recording />
        </More>
      </Folds>
    </Card>
  )
}

// Hairs that a pull took for good. They stay away until somebody asks for them.
function LostHairs() {
  const lost = useCase(c => c.readings?.lost), earlier = useCase(c => c.plot?.earlier) ?? 0
  const all = ([['release', 'came out'], ['break', 'snapped'], ['cut', 'cut']] as const).filter(([kind]) => lost?.[kind]).map(([kind, how]) => `${whole(lost![kind])} ${how}`)
  if (earlier) all.push(`${whole(earlier)} on earlier days`)
  if (!all.length) return null
  return (
    <div className="mt-1.5 flex items-center gap-2 rounded-2xl bg-accent py-1.5 pr-1.5 pl-3 text-[13px] text-accent-foreground">
      <span className="flex-1">Hairs lost: {all.join(', ')}</span>
      <Button variant="secondary" size="sm" className="bg-card" onClick={() => void lab.act('Putting the hairs back', 'putAllBack')} hint="All of them stand in their holes again">Put back</Button>
    </div>
  )
}

function PullReadings() {
  const r = useCase(c => c.readings), square = useSquare(), byHair = useLab(s => s.tool === 'hair') || square
  if (!r) return <Note>This case has a head that does not give way, so there is nothing to read.</Note>
  // A part that was cut off has no root, so nothing of the scalp belongs to it.
  const hair = r.kind === 'hair' || (r.kind === 'none' && byHair), held = r.kind !== 'none', now = (text: string) => r.free ? '–' : text
  // Nothing of it can be read without a hand. What stays is how hard it was pulled at most, and ten dashes would only hide that.
  const last: Reading[] = r.of && r.peakN > 0 ? [['Highest pull', force(r.peakN), r.of.kind ? hairName(r.of as Parameters<typeof hairName>[0]) : r.of.id]] : []
  const rows: Reading[] = !held ? last : [
    ['Pull now', now(force(r.pullN))],
    ...(hair ? [] : [['Force of the hand', force(r.handN), `with the weight of the ${r.free ? 'part' : 'loc'}`] as Reading]),
    ['Highest pull', now(force(r.peakN))],
    ['Skin rises', now(mm(r.liftMm, 2))],
    ['Skin slides', now(mm(r.slideMm, 2))],
    ...(hair ? [
      ['Coil opened', mm(r.coilMm, 1)], ['Hair stretched', mm(r.stretchMm, 2)], ['Root moved up', mm(r.slipMm, 2)],
    ] as Reading[] : [
      ['Root of the loc turns', now(`${r.turnDeg.toFixed(1)}°`)], ['Hairs that hold', now(whole(r.hairs)), r.free ? undefined : `${whole(r.pulling)} tight`],
      ['Load on the tightest tenth', now(`${(100 * r.topTenthShare).toFixed(0)}%`)], ['Largest pull on one hair', now(force(r.largestN))],
      ['Slid through the fingers', mm(r.gripMm, 1)],
    ] as Reading[]),
  ]
  return (
    <>
      {rows.length > 0 && <Readings rows={rows} label="What the pull does" />}
      {!held && <p className={cn('text-[13px]', last.length > 0 && 'mt-2')}>{last.length ? 'The other numbers stand here while you pull.' : `Nothing is pulled. While you pull a ${hair ? 'hair' : 'loc'}, its numbers stand here.`}</p>}
      <Note className="mt-2">The model works these out from published measurements and estimates. They were not checked on a person, and they do not tell what is safe.</Note>
    </>
  )
}
