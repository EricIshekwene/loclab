import {cn} from 'cn'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {useSpotlight} from './spotlight'

// `setting` is its key in the simulator, so that the search can find it.
export function SwitchRow({name, help, on, set, disabled = false, setting}: {name: string; help?: string; on: boolean; set(on: boolean): void; disabled?: boolean; setting?: string}) {
  const {bright, row} = useSpotlight(setting)
  return (
    <div ref={row} data-setting={setting} className={cn('-mx-2 rounded-2xl px-2 transition-colors', bright && 'bg-accent')}>
      <Label data-hint={help && 'beside'} className="flex items-center gap-3 py-1.5 font-normal has-disabled:opacity-50 pointer-coarse:min-h-11">
        <span className="grid flex-1 gap-0.5"><span className="font-medium">{name}</span>{help && <span className="text-xs leading-snug text-muted-foreground">{help}</span>}</span>
        <Switch checked={on} disabled={disabled} onCheckedChange={set} />
      </Label>
    </div>
  )
}
