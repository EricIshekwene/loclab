// The contact solver reads the scalp volume once, when it starts. So the
// volume has to be in place first. The two-loc patch does not need it.
import {readVolume} from './volume.js'

export async function loadEngine(scalp) {
  if (scalp && !globalThis.LocLabSkin) globalThis.LocLabSkin = await readVolume(scalp)
  await import('../sim-engine.js')
  return globalThis.LabEngine
}
