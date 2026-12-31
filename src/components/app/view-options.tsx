// What the 3D view shows. None of this changes the simulation.
import type {ReactElement} from 'react'
import {Label} from '@/components/ui/label'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Separator} from '@/components/ui/separator'
import {Switch} from '@/components/ui/switch'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab} from '@/state/lab'
import type {Layer} from '@/viewer/hair'

const layers: [Layer, string, string][] = [
  ['hair', 'Hair', 'Every loc with its hairs'], ['roots', 'Roots', 'Only the hair near the scalp'], ['guides', 'Guides', 'The line that each loc follows in the simulator'],
]
type Flag = 'felt' | 'shadows' | 'grid' | 'flat' | 'finest' | 'probes'

export function Flick({flag, name, note, invert = false}: {flag: Flag; name: string; note: string; invert?: boolean}) {
  const on = useLab(s => s[flag]) !== invert
  return (
    <Label className="flex w-full items-center gap-3 py-1.5 font-normal">
      <span className="grid flex-1 gap-0.5"><span className="font-medium">{name}</span><span className="text-xs text-muted-foreground">{note}</span></span>
      <Switch checked={on} onCheckedChange={value => lab.setView({[flag]: value !== invert})} />
    </Label>
  )
}

export function ViewOptions({children}: {children: ReactElement}) {
  const layer = useLab(s => s.layer), crossing = useCase(c => !!c.settings.cross)
  return (
    <Popover>
      <PopoverTrigger render={children} />
      <PopoverContent align="end" sideOffset={10} className="w-80 gap-2 rounded-3xl p-4">
        <ToggleGroup value={[layer]} onValueChange={([value]) => { if (value) lab.setLayer(value as Layer) }} className="w-full gap-1 rounded-full bg-muted p-1" aria-label="Layer">
          {layers.map(([value, name]) => (
            <ToggleGroupItem key={value} value={value} className="h-8 flex-1 rounded-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{name}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="px-1 text-xs text-muted-foreground">{layers.find(l => l[0] === layer)![2]}</p>
        <Separator className="my-1" />
        <Flick flag="felt" invert name="Only simulated hairs" note="Hides the painted curls on the surface of the locs" />
        <Flick flag="finest" name="Full detail everywhere" note="Draws every point of every hair. Slower." />
        <Flick flag="shadows" name="Shadows" note="Locs cast shadows on the face and on each other" />
        <Flick flag="grid" name="Floor grid" note="A ruler on the floor in millimetres" />
        <Flick flag="flat" name="No perspective" note="For comparing sizes, as in a drawing" />
        <Flick flag="probes" name="Test hairs" note="Two single hairs between the chosen loc and its neighbour" />
        {crossing && <TraceFlick />}
      </PopoverContent>
    </Popover>
  )
}
function TraceFlick() {
  const on = useLab(s => s.trace)
  return (
    <Label className="flex w-full items-center gap-3 py-1.5 font-normal">
      <span className="grid flex-1 gap-0.5"><span className="font-medium">Highlight strand X01</span><span className="text-xs text-muted-foreground">Shows the test strand through the hair</span></span>
      <Switch checked={on} onCheckedChange={trace => lab.setView({trace})} />
    </Label>
  )
}
