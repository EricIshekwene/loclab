// Opening files and handing files to the person.
import {generatorVersion} from '#lab/section-key.js'
import {unchanged, wordsFor} from '@/sim/words'
import {tell} from './tell'
import {lab} from './lab'
import {viewOf} from './views'

export function save(name: string, data: Blob | string | object, type = 'application/json', more = '') {
  const blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data)], {type: type + ';charset=utf-8'})
  const link = document.createElement('a'), url = URL.createObjectURL(blob)
  link.href = url; link.download = name
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  tell('Saved as ' + name + more)
}
export const saveJson = (name: string, data: object, more = '') => save(name + '.json', data, undefined, more)

// The name of a file says what is in it: the head, the view and the day.
const named = () => { const {seed = '', ageDays = 0} = lab.case?.settings ?? {}; return `LocLab-${seed}-${viewOf(lab.state.workspace).name.toLowerCase().replace(' ', '-')}-day-${ageDays}` }
export async function saveCase() {
  // While the hair grows on screen it is only looked at. The file gets the day that stands there.
  const {layer, trace, probes, growing} = lab.state
  if (growing) await lab.still()
  const record = await lab.act('Saving the case', 'snapshot', {camera: lab.viewer.rig.record(), display: layer === 'guides' ? 'guide' : layer, trace, showProbes: probes})
  if (record) saveJson(named(), record, growing ? '. Time has stopped on that day.' : '')
}
export async function saveMotion() {
  const record = await lab.call('motionRecord')
  if (record) saveJson(named() + '-motion', record); else tell('Nothing has moved yet. Switch real physics on and pull something first.')
}
// A saved picture always has every point of every hair, also of those that are
// drawn more simply on screen because they are far away.
export async function savePicture() {
  await lab.still()
  let stopped = false
  const blob = await lab.run('Drawing every hair in full detail', tell => {
    tell({share: 0, stop: () => { stopped = true }})
    return lab.viewer.photo({free: true, progress: share => tell({share}), stopped: () => stopped})
  })
  if (blob) save(named() + '.png', blob)
  else if (stopped) tell('Stopped. No picture was saved.')
  else tell('No picture was saved, because the view changed meanwhile.', {action: {label: 'Again', onClick: () => void savePicture()}})
}

const largest = 268435456
// The newest of each kind of file that this LocLab can open.
const newest: Record<string, number> = {LocLab: 3, 'LocLab.Square': 1, 'LocLab.Study': 2, 'LocLab.Field': 1}
const newer = () => `A newer LocLab has saved this file. ${location.protocol === 'file:' ? 'Open it in the newest one.' : 'Reload the page to get the newest one, then open it again.'}`
// Why a file can't be opened. Empty when it looks right.
function refusal(format: string) {
  const [, kind, number] = /^(LocLab(?:\.[A-Za-z]+)*)\.(\d+)$/.exec(format) ?? []
  if (!kind) return 'This is not a LocLab case or study.'
  if (!newest[kind]) return 'This file holds results of LocLab, not a case. LocLab opens cases, trial plans and contact tests.'
  if (Number(number) > newest[kind]) return newer()
  return ''
}
// A case, a study with trial plans or a contact trial. It opens in the view that
// it belongs to. When something in it is wrong, nothing changes.
export async function openFile(file: File) {
  // Of several files one after the other each message says which one it is about.
  await lab.run('Opening ' + file.name, () => read(file).catch(error => { throw Error(`Can’t open ${file.name}. ${unchanged(wordsFor(error))}`) }), true)
}
async function read(file: File) {
  const refuse = (why: string) => { throw Error(why) }
  if (file.size > largest) refuse('This file is larger than 256 MB, so it can’t be a LocLab case.')
  let record: any
  try { record = JSON.parse(await file.text()) } catch { refuse('This file can’t be read. LocLab opens the .json files that it saved.') }
  const version = String(record?.version ?? record?.format ?? ''), why = refusal(version)
  if (why) refuse(why)
  if (version.startsWith('LocLab.Study')) {
    if (await lab.openRecord(record)) { lab.show('tests', 'plan'); tell('The trial plan is open.') }
    return
  }
  const trial = version === 'LocLab.Field.1', data = trial ? record.input : record
  if (!data?.settings || trial && refusal(String(data.version ?? ''))) refuse('Something in this file is missing.')
  const c = record.config
  if (trial && !(typeof c?.compare === 'boolean' && c.friction >= 0 && c.friction <= 1 && c.amplitudeMm >= 0 && c.amplitudeMm <= .24 && [4, 8, 16].includes(c.steps))) refuse('The settings of this contact test can’t be read.')
  // What doesn't fit here can be right where it was saved.
  const view = await lab.openRecord(data).catch((error: unknown) => { throw data.grownBy > generatorVersion ? Error(newer()) : error })
  if (!view) return
  if (view.camera) lab.lookLike(view.camera)
  lab.setLayer(view.display === 'guide' ? 'guides' : view.display === 'roots' ? 'roots' : 'hair')
  lab.setView({trace: !!view.trace, probes: !!view.showProbes})
  lab.offerUndo(`${file.name} is open.`)
  if (trial) { lab.store.set({trial: {amplitudeMm: c.amplitudeMm, friction: c.friction, steps: c.steps, compare: c.compare}}); lab.show('tests', 'roots'); tell('The contact test is ready to run again with the same press.') }
}
export function chooseFile() {
  const input = document.createElement('input')
  input.type = 'file'; input.accept = '.json,application/json'
  input.onchange = () => { const file = input.files?.[0]; if (file) void openFile(file) }
  input.click()
}
