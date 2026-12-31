import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'

export function SwitchRow({name, help, on, set, disabled = false}: {name: string; help?: string; on: boolean; set(on: boolean): void; disabled?: boolean}) {
  return (
    <Label className="flex items-center gap-3 py-1.5 font-normal has-disabled:opacity-50">
      <span className="grid flex-1 gap-0.5"><span className="font-medium">{name}</span>{help && <span className="text-xs leading-snug text-muted-foreground">{help}</span>}</span>
      <Switch checked={on} disabled={disabled} onCheckedChange={set} />
    </Label>
  )
}
