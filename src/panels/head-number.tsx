// The number that makes a head this head: to read, to copy, and to type in again.
import {Copy} from 'lucide-react'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {Note} from '@/components/app/stats'
import {lab, useSetting} from '@/state/lab'

export function HeadNumber() {
  const seed = Number(useSetting('seed') ?? 1), [why, setWhy] = useState('')
  return <>
    <div className="flex items-center gap-1 text-[13px]">
      <span className="flex-1 text-muted-foreground">Number of the head</span>
      <NumberField value={seed} set={next => { if (next !== null) lab.setHead(next) }} say={setWhy} min={1} max={2147483646} grid={1} aria-label="Number of the head" hint="Type another number to see its head" className="h-8 w-28 px-2 text-right text-[13px] pointer-coarse:h-10" />
      <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.copy(String(seed), 'The number of this head is copied.')} aria-label="Copy the number" hint="Copies the number. Together with the same settings it brings exactly this head back."><Copy /></Button>
    </div>
    {why && <p role="status" className="text-xs text-muted-foreground">{why}</p>}
    <Note className="mt-1">The same number and the same settings always give the same head. Randomize picks a number by chance.</Note>
  </>
}
