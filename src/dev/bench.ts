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
const viewer = new Viewer(canvas, {
  want: jobs => client.build(jobs), tap: hit => { if (hit?.kind === 'loc') viewer.choose(hit.id) }, hold: grip => client.call(workspace, 'hold', grip),
  drag: target => client.drag(workspace, target), drop: () => client.call(workspace, 'letGo'), hover() {}, view() {}, trouble: console.error,
  frame() { const p = viewer.hair.progress; if (p.first === 1) mark('complete'); if (p.done === 1) mark('finished') },
})
const client = new SimClient({
  strands: m => { mark('strands'); if (viewer.setStrands(m)) viewer.go('threeQuarter', true) },
  pose: p => viewer.setPose(p), state() {}, section: (key, level, section) => { mark('first'); viewer.add(key, level, section) },
  failed: (key, level, error) => { console.error(key, level, error); viewer.hair.failed(key, level) }, notices: n => n.forEach(x => console.info(x.text)),
})
client.onbroken = message => console.error(message)
if (workspace === 'head' && !query.has('bare')) viewer.loadHead().then(() => mark('head'))
if (query.has('bare')) viewer.loadHead().then(() => viewer.go('threeQuarter', true))
else client.ready.then(() => { mark('engine'); return client.open(workspace, query.has('day') ? {ageDays: Number(query.get('day'))} : undefined) })
Object.assign(window, {bench: {viewer, client, marks, started, workspace}})
