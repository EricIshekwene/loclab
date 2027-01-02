// What the 3D view shows. None of this changes the simulation.
import {useEffect, useState} from 'react'
import {EyeOff} from 'lucide-react'
import {UnderSwitch} from '@/components/app/layers'
import {SwitchRow} from '@/components/app/switch-row'
import {Card, closePanel} from '@/components/app/panel'
import {Note, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {Kbd} from '@/components/ui/kbd'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab} from '@/state/lab'
import {switchKey} from '#lab/hair/settings.js'
import type {Workspace} from '@/sim/protocol'
import {layerIn} from '@/state/views'
import type {Layer} from '@/viewer/hair'
import type {LightName} from '@/viewer/light'
import {useSquare} from './square'

export const layers: [Layer, string, string][] = [
  ['hair', 'Hair', 'Every loc with its hairs.'], ['roots', 'Roots', 'Only the hair near the scalp.'], ['guides', 'Guides', 'The line that each loc follows in the simulator.'],
]
export const lights: [LightName, string, string][] = [
  ['studio', 'Studio', 'Soft light from the left and behind.'], ['window', 'Window', 'Very soft light from one side.'],
  ['sun', 'Sun', 'Hard light from high up, under blue sky.'], ['flash', 'Flash', 'A small lamp right above the camera.'],
]
export type Flag = 'felt' | 'shadows' | 'grid' | 'flat' | 'finest'
// `invert` marks a switch that is on when its flag is off.
export const flags: {flag: Flag; name: string; note: string; words: string; invert?: boolean}[] = [
  {flag: 'felt', invert: true, name: 'Only simulated hairs', note: 'Hides the painted curls on the locs.', words: 'painted felt texture surface real'},
  {flag: 'finest', name: 'Full detail everywhere', note: 'Every point of every hair, but slower.', words: 'level quality fibres density'},
  {flag: 'shadows', name: 'Shadows', note: 'Locs cast shadows on the face and each other.', words: 'light'},
  {flag: 'grid', name: 'Scale and floor grid', note: 'A scale in millimetres, and lines on the floor.', words: 'ruler size measure'},
  {flag: 'flat', name: 'No perspective', note: 'For comparing sizes, as in a drawing.', words: 'orthographic flat lens camera'},
]

// Locs of nothing but their own hairs have nothing painted on them.
// On a square of scalp every hair is drawn with every point anyway, and there are no guides. Only the whole head stands over a floor.
export const flagsOf = (ownHairs: boolean, workspace: Workspace) => flags.filter(({flag}) => workspace === 'scalp' ? flag !== 'felt' && flag !== 'finest' : !ownHairs || flag !== 'felt')
  .map(f => f.flag === 'shadows' && workspace === 'scalp' ? {...f, note: 'Hairs cast shadows on the skin and each other.'} : f.flag === 'grid' && workspace !== 'head' ? {...f, name: 'Scale', note: 'A scale in millimetres.'} : f)
export const layersOf = (square: boolean) => layers.filter(([layer]) => !square || layerIn('scalp', layer) === layer).map(([layer, name, about]) => [layer, name, square && layer === 'hair' ? 'Every single hair.' : about] as typeof layers[number])

export function ShowPanel({className}: {className?: string}) {
  const layer = useLab(s => layerIn(s.workspace, s.layer)), light = useLab(s => s.light), workspace = useLab(s => s.workspace), square = useSquare(), ownHairs = useCase(c => c.settings[switchKey] === true) ?? false
  return (
    <Card title="What to show" onClose={closePanel} className={className}>
      <Choice label="Layer" all={layersOf(square)} value={layer} pick={value => lab.setLayer(value)} />
      <Choice label="Light" all={lights} value={light} pick={value => lab.setView({light: value})} title />
      <UnderSwitch />
      {flagsOf(ownHairs, workspace).map(item => <Flick key={item.flag} {...item} />)}
      {ownHairs && !square && layer === 'hair' && <Drawn />}
      <Note className="mt-2">None of this changes the simulation.</Note>
      <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => lab.hide(true)} hint="Only the model stays. M or Esc brings everything back."><EyeOff />Hide all panels<Kbd className="ml-1 pointer-coarse:hidden">M</Kbd></Button>
    </Card>
  )
}
function Choice<T extends string>({label, all, value, pick, title = false}: {label: string; all: [T, string, string][]; value: T; pick(value: T): void; title?: boolean}) {
  return (
    <div className="mb-2.5 grid gap-1.5">
      {title && <span className="text-sm font-medium" aria-hidden>{label}</span>}
      <ToggleGroup value={[value]} onValueChange={([next]) => { if (next) pick(next as T) }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label={label}>
        {all.map(([id, name, about]) => (
          <ToggleGroupItem key={id} value={id} hint={about} className="h-9 min-w-0 flex-1 rounded-full px-2 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{name}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Note>{all.find(l => l[0] === value)![2]}</Note>
    </div>
  )
}
// How many of the hairs the picture holds. From afar it is every second one.
function Drawn() {
  const [now, setNow] = useState({shown: 0, hairs: 0})
  useEffect(() => {
    const read = () => { const {shown, hairs} = lab.viewer.hair.stats(); setNow(old => old.shown === shown && old.hairs === hairs ? old : {shown, hairs}) }
    read()
    return lab.onFrame(read)
  }, [])
  if (!now.shown) return null
  return <Note className="mt-2">{now.shown < .98 * now.hairs ? `Drawn from here: ${whole(now.shown)} of ${whole(now.hairs)} hairs, each a little wider to make up for the others. Closer by, all of them are drawn.` : `All ${whole(now.hairs)} hairs are drawn, as deep into each loc as light can reach.`}</Note>
}
function Flick({flag, name, note, invert = false}: {flag: Flag; name: string; note: string; invert?: boolean}) {
  const on = useLab(s => s[flag]) !== invert
  return <SwitchRow name={name} help={note} on={on} set={value => lab.setView({[flag]: value !== invert})} />
}
