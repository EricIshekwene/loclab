// Pulling, turning and the forces on the hair.
import type {ComponentType} from 'react'
import {Hand, Move3d, Pipette, Rotate3d, type LucideProps} from 'lucide-react'
import {cn} from 'cn'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {SettingRow} from '@/components/app/setting-row'
import {mm, Note, Readings, Title} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab} from '@/state/lab'
import {saveJson} from '@/state/files'
import type {Tool} from '@/viewer/viewer'

export interface ToolItem { tool: Tool; name: string; help: string; icon: ComponentType<LucideProps> }
export const tools: ToolItem[] = [
  {tool: 'pull', name: 'Pull a loc', help: 'Drag any loc. Outside the hair, dragging turns the view.', icon: Hand},
  {tool: 'hair', name: 'Pull one hair', help: 'Click one hair of the chosen loc, then drag it.', icon: Pipette},
  {tool: 'turn', name: 'Turn the head', help: 'Drag to nod or shake the head. The hair follows.', icon: Rotate3d},
  {tool: 'move', name: 'Move the head', help: 'Drag to move the head through the room.', icon: Move3d},
]

export function MotionPanel({className}: {className?: string}) {
  const tool = useLab(s => s.tool), playing = useCase(c => c.playing), changed = useCase(c => c.changed || !c.staticPose), speed = useLab(s => s.speed), hair = useCase(c => c.hair)
  const info = useCase(c => c.info), peaks = useCase(c => c.peaks) ?? {}, ticks = useCase(c => c.ticks) ?? 0, recorded = useCase(c => c.recorded) ?? 0, seed = useCase(c => c.settings.seed)
  const pair = useCase(c => c.pair) ?? []
  const pick = (next: Tool) => lab.setTool(tool === next || (next === 'hair' && tool === 'pick-hair') ? 'look' : next === 'hair' && !hair ? 'pick-hair' : next)
  const contact = info?.clearance, now = (value: number | undefined, unit = 1, digits = 2) => value === undefined ? '–' : (value * unit).toFixed(digits)
  return (
    <Card title="Motion" onClose={closePanel} className={className}>
      <ToggleGroup value={[playing ? 'moving' : 'still']} onValueChange={([value]) => { if (value) void lab.call(value === 'moving' ? 'play' : 'pause') }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Motion">
        <ToggleGroupItem value="still" className="h-9 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">Still</ToggleGroupItem>
        <ToggleGroupItem value="moving" className="h-9 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">Moving</ToggleGroupItem>
      </ToggleGroup>
      <Note className="mt-1.5">{playing ? speed < .97 ? `Gravity is on. This computer runs it at ${Math.max(1, Math.round(speed * 100))}% of real speed.` : 'Gravity is on, in real time.' : 'The hair holds its shape. Pulling still works.'}</Note>

      <Title>Tools</Title>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Tools">
        {tools.map(({tool: id, name, icon: Icon}) => {
          const on = tool === id || (id === 'hair' && tool === 'pick-hair')
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => pick(id)} className={cn('flex h-16 flex-col justify-center gap-1.5 rounded-2xl bg-muted px-3 text-left text-[13px] font-medium outline-none transition-colors',
              'hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50')}>
              <Icon className="size-4.5 text-primary" strokeWidth={1.8} aria-hidden />{name}
            </button>
          )
        })}
      </div>
      <Note className="mt-1.5">{tool === 'pick-hair' ? 'Zoom in and click a hair at the root of the chosen loc.' : tools.find(t => t.tool === tool)?.help ?? 'You can also click a loc and drag it, without a tool.'}</Note>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" disabled={!changed} onClick={() => void lab.act('Letting go of all pulls', 'releasePulls')}>Undo all pulls</Button>
        <Button variant="secondary" size="sm" disabled={!changed} onClick={() => void lab.act('Settling the hair', 'standStill')}>Back to rest</Button>
        <Button variant="secondary" size="sm" onClick={() => void lab.call('straighten')}>Head upright</Button>
        <Button variant="secondary" size="sm" onClick={() => void lab.call('straighten', true)}>Head to the middle</Button>
      </div>

      <Title>Forces</Title>
      <SettingRow name="gravity" />
      <Button variant="secondary" size="sm" className="w-full" onClick={() => void lab.call('earth')}>Let it hang under Earth’s gravity</Button>

      <Folds holds={{'Material of the locs': ['stiffness', 'damping', 'density']}}>
        <More title="Material of the locs">
          <SettingRow name="stiffness" /><SettingRow name="damping" /><SettingRow name="density" />
          <Note>These three are guesses. They have not been measured on real locs.</Note>
        </More>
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
