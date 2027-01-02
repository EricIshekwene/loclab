// How hard the hand pulls: beside the loc or the hair, and on a small screen in the bar of the hand.
import type {Readings} from '@/sim/protocol'
import {useCase, useLab} from '@/state/lab'
import {inHand} from '@/state/reading'
import {force} from './stats'

// What the hand pulls right now, or null.
export function usePull() {
  const readings = useCase(c => c.readings), letGo = useLab(s => s.letGo), byHair = useLab(s => s.tool === 'hair' || s.workspace === 'scalp')
  if (letGo || !readings || readings.kind !== (byHair ? 'hair' : 'loc')) return null
  // A hair that has snapped or come out is no longer pulled, though a piece of it is still in the hand. A loc that hangs slack in the hand is still held.
  return byHair && readings.pullN < .0005 && readings.peakN > .02 ? null : readings
}
// How hard it is pulled. A loc that is lifted hangs on the hand long before its root is pulled. Hairs that it loses are told at
// once, and count more than how far the skin rises. A part that was cut off hangs on the hand alone, or on a loc that it has grown into.
export function Pulling({name, pull}: {name: string; pull: Readings}) {
  const {free} = pull, carried = !!free || pull.kind === 'loc' && pull.pullN < .0005 && pull.handN >= .0005
  return <>
    <span className="tabular text-sm leading-5 font-semibold whitespace-nowrap">{force(carried ? pull.handN : pull.pullN)}</span>
    <span className="tabular text-xs leading-4 whitespace-nowrap text-muted-foreground">{name} · {pull.gave ? `${pull.gave} ${pull.gave > 1 ? 'hairs' : 'hair'} lost` : free?.tied.length ? `grown into ${free.tied.map(id => id.split('#')[0]).join(' and ')}` : carried ? inHand(pull) : `skin rises ${Math.max(0, pull.liftMm).toFixed(1)} mm`}</span>
  </>
}
