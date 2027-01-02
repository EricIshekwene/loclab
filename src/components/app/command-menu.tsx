// Everything in one place, by name. Opens from the LocLab button or a key.
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {
  ArrowDown, CalendarPlus, Camera, Clapperboard, CornerUpLeft, CornerUpRight, Dices, Eye, EyeOff, FlaskConical, FolderOpen, Focus, GitCompareArrows, History, Info, Keyboard, Layers2, Lock, MoveHorizontal, Pause, Play, Replace, RotateCcw, Save, ScanFace, SlidersHorizontal, Sprout, ZoomIn, ZoomOut, Lightbulb,
} from 'lucide-react'
import {defaultFilter} from 'cmdk'
import {switchKey} from '#lab/hair/settings.js'
import {hairSettings, scalpSettings, settings, squareSettings, switches} from '#lab/settings.js'
import {Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut} from '@/components/ui/command'
import * as grown from '@/panels/grown'
import {cardOf, keysOf, locScalp, useLiving, byClock} from '@/panels/scalp'
import {flagsOf, layersOf, lights} from '@/panels/show'
import {squareCard} from '@/panels/square'
import {pages} from '@/panels/tests'
import {tools} from '@/panels/tools'
import {chooseFile, saveCase, saveMotion, savePicture} from '@/state/files'
import {lab, useCase, useLab, useSettings, type PanelName} from '@/state/lab'
import type {Direction} from '@/viewer/camera'
import {eventsOf, grownKinds, kindsOf, openKinds} from '@/state/events'
import {canPull, viewOf, views} from '@/state/views'
import {panels} from './rail'
import type {Item} from '@/state/reading'
import {nearly} from '@/state/typed'
import {command} from './top-bar'
import {useScreen} from './use-screen'

const homes: Record<string, [PanelName, string?]> = {hair: ['hair'], vary: ['hair'], head: ['head'], motion: ['tools'], material: ['tools'], growth: ['growth'], crossing: ['tests', 'crossing']}
const sides: [Direction, string, string][] = [['front', 'Front', '1'], ['crown', 'Crown', '2'], ['back', 'Back', '3'], ['left', 'Left side', '4'], ['right', 'Right side', '5'], ['threeQuarter', 'Three-quarter view', '0']]
// The settings of the growth engine call their group "hair", like the older ones for the look of a loc.
const grownGroup = 'grown', grownRows = (hairSettings as unknown as Item[]).map(s => ({...s, group: grownGroup}))
// What is done on a day has its values in the form for it, or in its line on the list as soon as it is planned.
const careDays = new Map([['serviceDay', 'retwist'], ['capture', 'retwist'], ['separationDay', 'separate']])

// On a square of scalp a setting has another card, or none when it only concerns locs.
const ofLocs = new Set(keysOf(locScalp))
const onSquare = (key: string, group: string): PanelName | null => ofLocs.has(key) ? null : group === 'scalp' ? cardOf(key) : key === 'gravity' ? 'tools' : squareCard(key)
const homeOf = (key: string, group: string): [PanelName, string?] => lab.state.workspace === 'scalp' ? [onSquare(key, group) ?? 'hair'] : careDays.has(key) ? ['growth'] : group === 'scalp' ? [cardOf(key)] : group === grownGroup ? [grown.cardOf(key)] : homes[group] ?? ['hair']
export function goToSetting(key: string, group: string) {
  const [panel, page = ''] = homeOf(key, group), care = careDays.get(key)
  if (care && !eventsOf(lab.case?.settings ?? {}).some(e => e.kind === care)) lab.plan(care); else lab.showSetting(key, panel, page)
}

// Only a few entries stand there from the start. All others come when somebody types.
// `off` says why an entry can't be used right now. It is found all the same, behind others that fit as well.
interface Entry {name: string; icon: ReactNode; run(): void; keys?: string; words?: string; card?: string; first?: boolean; off?: string}
// How well an entry fits what was typed. What it is called comes before the
// words that describe it, and those have to begin with what was typed.
const plain = (text: string) => ' ' + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')
function fit({name, words = ''}: Entry, search: string) {
  const own = defaultFilter(name, search), about = plain(words), typed = plain(search === '?' ? 'help' : search).trim(), called = plain(name).trim().split(' ')
  if (!typed) return own > .08 ? own : 0
  const near = typed.split(' ').every(word => called.some(w => w.startsWith(word) || nearly(word, w)))
  return Math.max(own > .08 ? own : 0, near ? .8 - .3 * (1 - Math.min(1, typed.length / name.length)) : 0, typed.split(' ').every(word => about.includes(' ' + word)) ? .4 : 0)
}

function Act({entry: {name, icon, keys, card, run, off}, group, found = false}: {entry: Entry; group: string; found?: boolean}) {
  return (
    <CommandItem value={[group, card, name].join(' ')} disabled={!!off} onSelect={() => { lab.store.set({menu: false}); run() }}>
      {icon}<span className="truncate">{name}</span>
      {keys && !off ? <CommandShortcut className="pointer-coarse:hidden">{keys}</CommandShortcut> : (off || card || found) && <CommandShortcut className="tracking-normal">{off ?? card ?? group}</CommandShortcut>}
    </CommandItem>
  )
}

export function CommandMenu() {
  const open = useLab(s => s.menu)
  return (
    <CommandDialog open={open} onOpenChange={menu => lab.store.set({menu})} title="LocLab menu" description="Search for a setting, a view or anything else that LocLab can do" className="top-3 sm:top-[10dvh] sm:max-w-lg">
      <Everything />
    </CommandDialog>
  )
}
// Only there while the menu is open.
function Everything() {
  const small = useScreen() !== 'wide'
  const growing = useLab(s => s.growing), physics = useLab(s => s.physics), undo = useCase(c => c.canUndo), redo = useCase(c => c.canRedo) || lab.state.dropped > 0, {last} = lab, baseline = useCase(c => c.baseline), sections = useCase(c => c.sections) ?? [], living = useLiving()
  const pulled = useCase(c => c.changed || !c.staticPose), lost = useCase(c => c.readings?.lost), out = !!lost && lost.release + lost.break > 0, gone = out || !!lost?.cut
  const now = useSettings(), ownHairs = now[switchKey] === true, growable = now[switchKey] !== undefined, square = useLab(s => s.workspace === 'scalp')
  const together = useLab(s => s.together), state = useLab(s => s), here = viewOf(state.workspace), {tool, layer: shown} = state
  const [search, setSearch] = useState(''), typed = search.trim(), list = useRef<HTMLDivElement>(null)
  // What fits best is at the top.
  useEffect(() => { list.current?.scrollTo({top: 0}) }, [typed])
  const labelOf = (panel: PanelName) => panels.find(p => p.name === panel)?.label
  const scale = <SlidersHorizontal />
  const entries: [string, (Entry | false | undefined)[]][] = [
    ['This case', [
      !square && {name: 'New head…', first: true, icon: <Sprout />, words: 'start over reset preset stage starter budding teen mature rooted', run: () => lab.store.set({dialog: 'new'})},
      {name: 'Reset everything', icon: <RotateCcw />, words: 'start over again new fresh clean default usual first head initial clear', run: () => void lab.startOver()},
      {name: 'Open a file…', first: true, icon: <FolderOpen />, words: 'load file json study', run: chooseFile},
      !!last && {name: 'Open your last case', first: true, icon: <History />, card: `${viewOf(last.view).name}, day ${Number(last.light.settings.ageDays).toLocaleString('en')}`, words: 'recent earlier before closed visit', run: () => void lab.openLast()},
      {name: 'Save this case', first: true, icon: <Save />, words: 'file json download export', run: () => void saveCase()},
      {name: 'Save a picture', first: true, icon: <Camera />, words: 'png image screenshot photo', run: () => void savePicture()},
      {name: 'Save the last motion', icon: <Clapperboard />, words: 'recording replay', run: () => void saveMotion()},
      {name: 'Randomize', icon: <Dices />, words: 'random shuffle chance seed', run: () => lab.randomize()},
      {name: 'Locked settings…', first: true, icon: <Lock />, words: 'lock unlock keep fixed randomize', run: () => lab.store.set({dialog: 'locks'})},
      {name: 'Undo', icon: <CornerUpLeft />, keys: command + 'Z', words: 'back take revert', off: undo ? undefined : 'nothing to take back', run: () => lab.undo()},
      {name: 'Redo', icon: <CornerUpRight />, keys: command + '⇧Z', words: 'again forward', off: redo ? undefined : 'nothing was taken back', run: () => lab.redo()},
      {name: 'Keep this case to compare with', first: true, icon: <GitCompareArrows />, words: 'baseline compare a b', run: () => void lab.keepBaseline()},
      baseline && {name: 'Change over to the kept case', first: true, icon: <Replace />, words: 'baseline swap a b', run: () => void lab.changeOver()},
      {name: together ? 'Apply each change at once' : 'Apply changes together', icon: scale, words: 'edit batch several', run: () => { lab.collect(!together); lab.show('hair') }},
    ]],
    ['View', [
      ...views.filter(v => v.view !== here.view).map(({view, name, about, words}) => ({name, icon: <ScanFace />, words: about + ' ' + words, run: () => void lab.open(view)})),
      {name: 'What to show…', first: true, icon: <Eye />, keys: 'V', words: 'eye display options layers shadows grid light', run: () => lab.show('show')},
      {name: state.under !== null ? 'Close the skin again' : 'Look under the skin', icon: <Layers2 />, words: 'look under the skin layers bone skull fat dermis cut open anatomy roots window scalp inside', run: () => { lab.lookUnder(state.under !== null ? null : lab.case?.selected ?? ''); if (small) lab.show(null) }},
      {name: 'Hide all panels', first: true, icon: <EyeOff />, keys: 'M', words: 'clean only model full screen interface', run: () => lab.hide(true)},
    ]],
    ['Do', [
      ...tools.filter(t => here.tools.includes(t.tool) && canPull(t.tool, here.view, now)).map(({tool: id, name, key, icon: Icon}) => ({name: tool === id ? name + ': stop' : name, icon: <Icon />, keys: key, words: 'tool drag hand', run: () => lab.setTool(tool === id ? 'look' : id)})),
      {name: `Real physics: turn ${physics ? 'off' : 'on'}`, icon: physics ? <Pause /> : <Play />, keys: 'Space', words: 'gravity play motion move moving hang still swing fall', run: () => void lab.physics()},
      {name: growing ? 'Stop growing' : 'Watch the hair grow', icon: <Sprout />, words: 'time growth play animation run', run: () => growing ? lab.stopGrowing() : void lab.grow()},
      openKinds(now, square).length > 0 && {name: 'Add care on a certain day…', first: true, icon: <CalendarPlus />, words: 'event plan wash cut retwist service maintenance', run: () => lab.plan()},
      ...openKinds(now, square).map(({kind, name, help, icon: Icon}) => ({name: `${name} on a certain day…`, icon: <Icon />, words: 'care event plan ' + help, run: () => lab.plan(kind)})),
      // What only locs of real hairs know leads to the switch for them.
      ...(growable && !ownHairs && !square ? grownKinds.filter(k => !kindsOf(now).some(o => o.kind === k.kind)) : []).map(({name, help, icon: Icon}) => ({name: `${name} on a certain day`, icon: <Icon />, card: 'needs real hairs', words: 'care event plan ' + help, run: () => lab.showSetting(switchKey, 'hair')})),
      {name: 'Undo all pulls', icon: <RotateCcw />, words: 'let go release reset back hang', off: pulled || out ? undefined : 'nothing was pulled', run: () => void lab.act('Letting go of all pulls', 'releasePulls')},
      {name: 'Back to rest', icon: <RotateCcw />, words: 'hang still settle stop calm', off: pulled ? undefined : 'hangs at rest already', run: () => void lab.act('Settling the hair', 'standStill')},
      {name: 'Put lost hairs back', icon: <RotateCcw />, words: 'came out snapped cut plucked', off: gone ? undefined : 'no hair is missing', run: () => void lab.act('Putting the hairs back', 'putAllBack')},
      {name: 'Let the hair hang', icon: <ArrowDown />, words: 'earth normal gravity physics fall', run: () => void lab.hang()},
      {name: 'Head upright', icon: <RotateCcw />, keys: 'R', words: 'tilt turn straight', run: () => void lab.upright()},
      !square && {name: 'Push locs apart where they overlap', icon: <MoveHorizontal />, words: 'contact touch room', run: () => void lab.makeRoom()},
    ]],
    ['Look', [
      ...sides.map(([side, name, key]) => ({name, icon: <Eye />, keys: key, words: 'view camera', run: () => lab.face(side)})),
      {name: 'Everything in view', icon: <Focus />, keys: 'F', words: 'fit view camera zoom all', run: () => lab.fit()},
      {name: 'Zoom in', icon: <ZoomIn />, keys: '+', words: 'view camera closer larger', run: () => lab.viewer.zoom(.7)},
      {name: 'Zoom out', icon: <ZoomOut />, keys: '−', words: 'view camera away smaller', run: () => lab.viewer.zoom(1.4)},
      ...layersOf(square).filter(l => l[0] !== shown).map(([layer, name, about]) => ({name: `Show the ${name.toLowerCase()}`, icon: <Eye />, words: 'layer display ' + about, run: () => lab.setLayer(layer)})),
      ...lights.filter(l => l[0] !== state.light).map(([light, name, about]) => ({name: `Light: ${name.toLowerCase()}`, icon: <Lightbulb />, words: 'lamp sun shine studio ' + about, run: () => lab.setView({light})})),
      ...flagsOf(ownHairs, state.workspace).map(({flag, name, note, words, invert = false}) => ({name: `${name}: turn ${state[flag] !== invert ? 'off' : 'on'}`, icon: <Eye />, words: note + ' ' + words, run: () => lab.setView({[flag]: !state[flag]})})),
    ]],
    ['Cards', [
      ...panels.filter(p => here.panels.includes(p.name)).map(({name, label, icon: Icon, about}) => ({name: label, icon: <Icon />, words: about, run: () => lab.show(name)})),
      // The tests are about locs. From a square of scalp they lead to the two locs.
      ...pages.map(({page, name, about, words}) => ({name, icon: <FlaskConical />, card: square ? 'Tests of two locs' : 'Tests', words: about + ' ' + words, run: async () => { if (square) await lab.open('pair'); lab.show('tests', page) }})),
    ]],
    ['Settings', [
      growable && !square && {name: `Real hairs only: turn ${ownHairs ? 'off' : 'on'}`, icon: scale, card: 'Hair', words: 'grow engine every hair hole day by day realistic', run: () => { lab.show('hair'); void lab.realHairs(!ownHairs) }},
      !square && {name: 'Stage', icon: scale, card: 'Hair', off: ownHairs ? 'not for real hairs' : undefined, words: 'starter budding teen mature rooted age', run: () => lab.show('hair')},
      !square && {name: 'Parting pattern', icon: scale, card: 'Hair', words: 'grid aligned staggered uneven even none freeform parting', run: () => goToSetting('pattern', 'hair')},
      ...[...settings as Item[], ...living ? scalpSettings as Item[] : [], ...ownHairs || square ? grownRows : [], ...square ? squareSettings as Item[] : []]
        .filter(s => s.key !== 'ageDays' && !(s.key === 'count' && here.view === 'pair') && (!square || !!onSquare(s.key, s.group)) && !byClock(s.key, lab.case?.settings ?? {}, square)).map(({key, label, group, help}) => ({name: label, icon: scale, off: ownHairs && !square && grown.without(key, group) ? 'not for real hairs' : undefined, card: labelOf(homeOf(key, group)[0]), words: help, run: () => goToSetting(key, group)})),
      ...(square ? [] : switches as {key: string; label: string; help: string}[]).map(({key, label, help}) => {
        const panel: PanelName = key === 'organicShaft' ? 'hair' : 'growth'
        return {name: label, icon: scale, card: labelOf(panel), words: help, off: ownHairs ? 'not for real hairs' : undefined, run: () => lab.showSetting(key, panel)}
      }),
    ]],
    ['Go to a loc', sections.map(id => ({name: id, icon: <Focus />, words: 'loc section', run: () => void lab.goToLoc(id)}))],
    ['Help', [
      {name: 'How LocLab works', first: true, keys: '?', icon: <Keyboard />, words: 'help instructions guide manual shortcuts keys mouse controls how', run: () => lab.store.set({dialog: 'help'})},
      {name: 'What the model can and can’t tell you', first: true, icon: <Info />, words: 'help about limits sources licences assumptions offline download', run: () => lab.store.set({dialog: 'about'})},
    ]],
  ]
  const groups = entries.map(([group, all]) => ({group, all: all.filter(e => !!e)}))
  const found = groups.flatMap(({group, all}) => all.map(entry => ({group, entry, score: typed ? fit(entry, typed) * (entry.off ? .7 : 1) : 0}))).filter(f => f.score).sort((a, b) => b.score - a.score)
  return (
    <Command loop shouldFilter={false}>
      <CommandInput placeholder="What do you want to do?" value={search} onValueChange={setSearch} />
      <CommandList ref={list} className="scroller max-h-[min(90dvh-7.5rem,36rem)]">
        {typed ? <CommandGroup>{found.map(({group, entry}) => <Act key={group + entry.card + entry.name} entry={entry} group={group} found />)}</CommandGroup>
          : groups.map(({group, all}) => all.some(e => e.first) && <CommandGroup key={group} heading={group}>{all.filter(e => e.first).map(entry => <Act key={group + entry.card + entry.name} entry={entry} group={group} />)}</CommandGroup>)}
        {typed && !found.length && <p role="status" className="px-4 py-6 text-center text-sm">Nothing with that name{square ? ' here. Locs and what belongs to them are in the views Full head and Two locs' : ''}.</p>}
      </CommandList>
      {!typed && <p className="border-t border-line px-4 pt-2.5 pb-2 text-xs text-muted-foreground">Type to find any setting, loc, view or test.</p>}
    </Command>
  )
}
