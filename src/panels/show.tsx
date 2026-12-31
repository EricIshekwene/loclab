// What the 3D view shows. None of this changes the simulation.
import {SwitchRow} from '@/components/app/switch-row'
import {Card, closePanel} from '@/components/app/panel'
import {Note} from '@/components/app/stats'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useLab} from '@/state/lab'
import type {Layer} from '@/viewer/hair'

export const layers: [Layer, string, string][] = [
  ['hair', 'Hair', 'Every loc with its hairs.'], ['roots', 'Roots', 'Only the hair near the scalp.'], ['guides', 'Guides', 'The line that each loc follows in the simulator.'],
]
export type Flag = 'felt' | 'shadows' | 'grid' | 'flat' | 'finest'
// `invert` marks a switch that is on when its flag is off.
export const flags: {flag: Flag; name: string; note: string; words: string; invert?: boolean}[] = [
  {flag: 'felt', invert: true, name: 'Only simulated hairs', note: 'Hides the painted curls on the surface of the locs', words: 'painted felt texture surface real'},
  {flag: 'finest', name: 'Full detail everywhere', note: 'Draws every point of every hair, also from afar. Slower.', words: 'level quality fibres density'},
  {flag: 'shadows', name: 'Shadows', note: 'Locs cast shadows on the face and on each other', words: 'light'},
  {flag: 'grid', name: 'Scale and floor grid', note: 'A scale in millimetres, and lines on the floor', words: 'ruler size measure'},
  {flag: 'flat', name: 'No perspective', note: 'For comparing sizes, as in a drawing', words: 'orthographic flat lens camera'},
]

export function ShowPanel({className}: {className?: string}) {
  const layer = useLab(s => s.layer)
  return (
    <Card title="What to show" onClose={closePanel} className={className}>
      <ToggleGroup value={[layer]} onValueChange={([value]) => { if (value) lab.setLayer(value as Layer) }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Layer">
        {layers.map(([value, name]) => (
          <ToggleGroupItem key={value} value={value} className="h-9 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{name}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Note className="mt-1.5 mb-2">{layers.find(l => l[0] === layer)![2]}</Note>
      {flags.map(item => <Flick key={item.flag} {...item} />)}
      <Note className="mt-2">None of this changes the simulation.</Note>
    </Card>
  )
}
function Flick({flag, name, note, invert = false}: {flag: Flag; name: string; note: string; invert?: boolean}) {
  const on = useLab(s => s[flag]) !== invert
  return <SwitchRow name={name} help={note} on={on} set={value => lab.setView({[flag]: value !== invert})} />
}
