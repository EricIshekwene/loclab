import {cn} from 'cn'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {split} from '@/state/short'
import {useSpotlight} from './spotlight'
import {Told} from './told'

// `setting` is its key in the simulator, so that the search can find it. Where `help` has more than one sentence, the rest waits behind "More".
export function SwitchRow({name, help, on, set, disabled = false, setting}: {name: string; help?: string; on: boolean; set(on: boolean): void; disabled?: boolean; setting?: string}) {
  const {bright, row} = useSpotlight(setting), {main, rest} = split(help)
  return (
    <div ref={row} data-setting={setting} className={cn('-mx-2 rounded-2xl px-2 transition-colors', bright && 'bg-accent')}>
      <Label data-hint={help && 'beside'} className="flex items-center gap-3 py-1.5 font-normal has-disabled:opacity-50 pointer-coarse:min-h-11">
        <span className="grid flex-1 gap-0.5"><span className="font-medium">{name}</span>{main && !rest && <span data-main="" className="text-xs leading-snug text-muted-foreground">{main}</span>}</span>
        <Switch checked={on} disabled={disabled} onCheckedChange={set} />
      </Label>
      {help && rest && <Told text={help} about={name} className="-mt-1.5 pr-12 pb-1.5 leading-snug text-muted-foreground" />}
    </div>
  )
}
