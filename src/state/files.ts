// Opening files and handing files to the person.
import {toast} from 'sonner'
import type {Workspace} from '@/sim/protocol'
import {lab} from './lab'

export function save(name: string, data: Blob | string | object, type = 'application/json') {
  const blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data)], {type: type + ';charset=utf-8'})
  const link = document.createElement('a'), url = URL.createObjectURL(blob)
  link.href = url; link.download = name
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  toast('Saved as ' + name)
}
export const saveJson = (name: string, data: object) => save(name + '.json', data)

const seedOf = () => lab.case?.settings.seed ?? ''
export async function saveCase() {
  const {layer, trace, probes} = lab.state
  const record = await lab.act('Saving the case', 'snapshot', {camera: lab.viewer.rig.record(), display: layer === 'guides' ? 'guide' : layer, trace, showProbes: probes})
  if (record) saveJson(`LocLab-${seedOf()}${lab.state.workspace === 'scalp' ? '-scalp' : lab.case?.settings.patch ? '-crop' : ''}`, record)
}
export async function saveMotion() {
  const record = await lab.call('motionRecord')
  if (record) saveJson('Motion-' + record.start.settings.seed, record); else toast('Nothing has moved yet. Pull something, or press Moving in the Tools card.')
}
// A saved picture always has every point of every hair, also of those that are
// drawn more simply on screen because they are far away.
export async function savePicture() {
  await lab.still()
  let stopped = false
  const blob = await lab.run('Drawing every hair in full detail', tell => {
    tell({share: 0, stop: () => { stopped = true }})
    return lab.viewer.photo({progress: share => tell({share}), stopped: () => stopped})
  })
  if (blob) save(`LocLab-${seedOf()}.png`, blob)
  else if (!stopped) toast('No picture was saved, because the view changed meanwhile.', {action: {label: 'Again', onClick: () => void savePicture()}})
}

const largest = 268435456
// A case, a study with trial plans or a contact trial. A file from the other
// workspace is opened there.
export async function openFile(file: File) {
  await lab.run('Opening ' + file.name, async () => {
    if (file.size > largest) throw Error('This file is larger than 256 MB, so it can’t be a LocLab case.')
    let record: any
    try { record = JSON.parse(await file.text()) } catch { throw Error('This file can’t be read. LocLab opens the .json files that it saved.') }
    const version = String(record?.version ?? '')
    if (version.startsWith('LocLab.Study')) {
      const where: Workspace = record.workspace === 'pair' ? 'pair' : 'head'
      await lab.open(where, undefined, true)
      const other = await lab.ask('loadStudy', record)
      if (other !== where && other) { await lab.open(other as Workspace, undefined, true); await lab.ask('loadStudy', record) }
      lab.show('tests', 'plan'); toast('The trial plan is open.')
      return
    }
    const trial = version === 'LocLab.Field.1', data = trial ? record.input : record
    const square = version === 'LocLab.Square.1'
    if (!data || !(square || /^LocLab\.[23]$/.test(String(data.version ?? '')))) throw Error('This is not a LocLab case or study. Nothing was changed.')
    const c = record.config
    if (trial && !(typeof c?.compare === 'boolean' && c.friction >= 0 && c.friction <= 1 && c.amplitudeMm >= 0 && c.amplitudeMm <= .24 && [4, 8, 16].includes(c.steps))) throw Error('The settings of this contact test can’t be read. Nothing was changed.')
    await lab.open(square ? 'scalp' : data.independentPair ? 'pair' : 'head', undefined, true)
    const view = await lab.ask('restore', data) as {camera?: any; display?: string; trace?: boolean; showProbes?: boolean}
    if (view?.camera) lab.lookLike(view.camera)
    lab.setLayer(view?.display === 'guide' ? 'guides' : view?.display === 'roots' ? 'roots' : 'hair')
    lab.setView({trace: !!view?.trace, probes: !!view?.showProbes})
    lab.offerUndo(`${file.name} is open.`)
    if (trial) { lab.store.set({trial: {amplitudeMm: c.amplitudeMm, friction: c.friction, steps: c.steps, compare: c.compare}}); lab.show('tests', 'roots'); toast('The contact test is ready to run again with the same press.') }
  })
}
export function chooseFile() {
  const input = document.createElement('input')
  input.type = 'file'; input.accept = '.json,application/json'
  input.onchange = () => { const file = input.files?.[0]; if (file) void openFile(file) }
  input.click()
}
