// A bare page with only the 3D view, for measuring and for comparing levels.
import '@/index.css'
import {SimClient} from '@/sim/client'
import {Viewer} from '@/viewer/viewer'

const canvas = document.createElement('canvas')
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;touch-action:none'
document.body.style.cssText = 'margin:0;height:100vh'
document.body.append(canvas)
const query = new URLSearchParams(location.search), workspace = query.get('w') === 'pair' ? 'pair' : 'head'
const started = performance.now(), marks: Record<string, number> = {}
const mark = (name: string) => { marks[name] ??= performance.now() }
// Marks are taken when the picture is finished, not when it is asked for.
let asked: string[] = [], pictures = 0
const costs: Record<string, Record<string, number>> = {}
const viewer = new Viewer(canvas, {
  want: jobs => client.build(jobs), tap: hit => { if (hit?.kind === 'loc') viewer.choose(hit.id) }, hold: grip => client.call(workspace, 'hold', grip),
  drag: target => client.drag(workspace, target), drop: () => client.call(workspace, 'letGo'), hover() {}, view() {}, veil() {}, trouble: console.error, missing: console.error,
  frame() { const p = viewer.hair.progress; asked = [...(viewer.headLoaded ? ['head on screen'] : []), ...(p.first === 1 ? ['complete'] : []), ...(p.done === 1 ? ['finished'] : []), ...(viewer.settled ? ['smooth'] : [])] },
  shown() { pictures++; for (const name of asked) mark(name) },
})
const client = new SimClient({
  strands: m => { mark('strands'); if (viewer.setStrands(m)) viewer.go('threeQuarter', true) },
  pose: p => viewer.setPose(p), state() {}, section: (key, level, section) => {
    mark('first')
    const t = costs[level] ??= {sections: 0, ms: 0, at: 0}
    t.sections++; t.ms += section.stats.ms; t.at = performance.now()
    for (const [k, v] of Object.entries(section.stats.time as Record<string, number>)) t[k] = (t[k] ?? 0) + v
    viewer.add(key, level, section)
  },
  failed: (key, level, error) => { console.error(key, level, error); viewer.hair.failed(key, level) }, notices: n => n.forEach(x => console.info(x.text)),
}, Number(query.get('workers') ?? 0))
client.onbroken = message => console.error(message)
if (workspace === 'head' && !query.has('bare')) viewer.loadHead().then(() => mark('head'))
if (query.has('bare')) { viewer.bare = true; viewer.loadHead()
  .then(() => viewer.go('threeQuarter', true)) }
else client.ready.then(() => { mark('engine'); return client.open(workspace, query.has('day') ? {ageDays: Number(query.get('day'))} : undefined) })
Object.assign(window, {bench: {viewer, client, marks, started, workspace, costs, get pictures() { return pictures }}})
