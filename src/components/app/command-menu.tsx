// Everything in one place, by name. Opens from the LocLab button or a key.
import {useState, type ReactNode} from 'react'
import {
  CalendarPlus, Camera, Clapperboard, CornerUpLeft, CornerUpRight, Dices, Eye, EyeOff, FlaskConical, FolderOpen, Focus, GitCompareArrows, HandHelping, History, Info, Keyboard, Pause, Play, Replace, RotateCcw, Save, ScanFace, SlidersHorizontal, Sprout, ZoomIn, ZoomOut, Lightbulb,
} from 'lucide-react'
import {defaultFilter} from 'cmdk'
import {switchKey} from '#lab/hair/settings.js'
import {hairSettings, scalpSettings, settings, squareSettings, switches} from '#lab/settings.js'
import {Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut} from '@/components/ui/command'
import * as grown from '@/panels/grown'
import {cardOf, useLiving} from '@/panels/scalp'
import {flagsOf, layersOf, lights} from '@/panels/show'
import {squareCard} from '@/panels/square'
import {pages} from '@/panels/tests'
import {tools} from '@/panels/tools'
import {chooseFile, saveCase, saveMotion, savePicture} from '@/state/files'
import {lab, useCase, useLab, useSettings, type PanelName} from '@/state/lab'
import type {Direction} from '@/viewer/camera'
import {openKinds} from '@/state/events'
import {canPull, viewOf, views} from '@/state/views'
import {panels} from './rail'
import type {Item} from './setting-row'
import {command} from './top-bar'

const homes: Record<string, [PanelName, string?]> = {hair: ['hair'], vary: ['hair'], head: ['head'], motion: ['tools'], material: ['tools'], growth: ['growth'], crossing: ['tests', 'crossing']}
const sides: [Direction, string, string][] = [['front', 'Front', '1'], ['crown', 'Crown', '2'], ['back', 'Back', '3'], ['left', 'Left side', '4'], ['right', 'Right side', '5'], ['threeQuarter', 'Three-quarter view', '0']]
// The settings of the growth engine call their group "hair", like the older ones for the look of a loc.
const grownGroup = 'grown', grownRows = (hairSettings as unknown as Item[]).map(s => ({...s, group: grownGroup}))
// Retwist and separation days are set where they happen, on the time track.
const careDays = new Set(['serviceDay', 'separationDay', 'capture'])

// On a square of scalp a setting has another card, or none when it only concerns locs.
const onSquare = (key: string, group: string): PanelName | null => group === 'scalp' ? cardOf(key) : key === 'gravity' ? 'tools' : squareCard(key)
const homeOf = (key: string, group: string): [PanelName, string?] => lab.state.workspace === 'scalp' ? [onSquare(key, group) ?? 'hair'] : careDays.has(key) ? ['growth'] : group === 'scalp' ? [cardOf(key)] : group === grownGroup ? [grown.cardOf(key)] : homes[group] ?? ['hair']
export function goToSetting(key: string, group: string) {
  const [panel, page = ''] = homeOf(key, group)
  lab.show(panel, page)
  if (!careDays.has(key)) setTimeout(() => lab.store.set({spotlight: key}), 60)
}

// A quiet entry is only there for those who search for it.
interface Entry {name: string; icon: ReactNode; run(): void; keys?: string; words?: string; card?: string; quiet?: boolean}
// How well an entry fits what was typed. What it is called comes before the
// words that describe it, and those have to begin with what was typed.
const plain = (text: string) => ' ' + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')
function fit({name, words = ''}: Entry, search: string) {
  const own = defaultFilter(name, search), about = plain(words)
  return Math.max(own > .08 ? own : 0, plain(search).trim().split(' ').every(word => about.includes(' ' + word)) ? .4 : 0)
}

function Act({entry: {name, icon, keys, card, run}, group, found = false}: {entry: Entry; group: string; found?: boolean}) {
  return (
    <CommandItem value={[group, card, name].join(' ')} onSelect={() => { lab.store.set({menu: false}); run() }}>
      {icon}<span className="truncate">{name}</span>
      {keys ? <CommandShortcut>{keys}</CommandShortcut> : (card || found) && <CommandShortcut className="tracking-normal">{card ?? group}</CommandShortcut>}
    </CommandItem>
  )
}

export function CommandMenu() {
  const open = useLab(s => s.menu)
  return (
    <CommandDialog open={open} onOpenChange={menu => lab.store.set({menu})} title="LocLab menu" description="Search for a setting, a view or anything else that LocLab can do" className="sm:max-w-lg">
      <Everything />
    </CommandDialog>
  )
}
// Only there while the menu is open.
function Everything() {
  const growing = useLab(s => s.growing), playing = useCase(c => c.playing), undo = useCase(c => c.canUndo), redo = useCase(c => c.canRedo) || lab.state.dropped > 0, {last} = lab, baseline = useCase(c => c.baseline), sections = useCase(c => c.sections) ?? [], living = useLiving()
  const now = useSettings(), ownHairs = now[switchKey] === true, growable = now[switchKey] !== undefined, square = useLab(s => s.workspace === 'scalp')
  const together = useLab(s => s.together), state = useLab(s => s), here = viewOf(state.workspace), {tool, layer: shown} = state
  const [search, setSearch] = useState(''), typed = search.trim()
  const labelOf = (panel: PanelName) => panels.find(p => p.name === panel)?.label
  const scale = <SlidersHorizontal />
  const entries: [string, (Entry | false | undefined)[]][] = [
    ['This case', [
      !square && {name: 'New head…', icon: <Sprout />, words: 'start over reset preset stage starter budding teen mature rooted', run: () => lab.store.set({dialog: 'new'})},
      {name: 'Open a file…', icon: <FolderOpen />, words: 'load file json study', run: chooseFile},
      !!last && {name: 'Open your last case', icon: <History />, card: `${viewOf(last.view).name}, day ${Number(last.light.settings.ageDays).toLocaleString('en')}`, words: 'recent earlier before closed visit', run: () => void lab.openLast()},
      {name: 'Save this case', icon: <Save />, words: 'file json download export', run: () => void saveCase()},
      {name: 'Save a picture', icon: <Camera />, words: 'png image screenshot photo', run: () => void savePicture()},
      {name: 'Save the last motion', icon: <Clapperboard />, words: 'recording replay', run: () => void saveMotion()},
      {name: 'Randomize', icon: <Dices />, words: 'random shuffle chance seed', run: () => void lab.randomize()},
      undo && {name: 'Undo', icon: <CornerUpLeft />, keys: command + 'Z', run: () => lab.undo()},
      redo && {name: 'Redo', icon: <CornerUpRight />, keys: command + '⇧Z', run: () => lab.redo()},
      {name: 'Keep this case to compare with', icon: <GitCompareArrows />, words: 'baseline compare a b', run: () => void lab.keepBaseline()},
      baseline && {name: 'Change over to the kept case', icon: <Replace />, words: 'baseline swap a b', run: () => void lab.act('Changing over', 'swapBaseline')},
      {name: together ? 'Apply each change at once' : 'Apply changes together', icon: scale, words: 'edit batch several', run: () => { lab.collect(!together); lab.show('hair') }},
    ]],
    ['View', [
      ...views.filter(v => v.view !== here.view).map(({view, name, about, words}) => ({name, icon: <ScanFace />, words: about + ' ' + words, run: () => void lab.open(view)})),
      {name: 'What to show…', icon: <Eye />, keys: 'V', words: 'eye display options layers shadows grid light', run: () => lab.show('show')},
      {name: 'Hide all panels', icon: <EyeOff />, keys: 'M', words: 'clean only model full screen interface', run: () => lab.hide(true)},
    ]],
    ['Do', [
      ...tools.filter(t => here.tools.includes(t.tool) && canPull(t.tool, here.view, now)).map(({tool: id, name, key, icon: Icon}) => ({name: tool === id ? name + ': stop' : name, icon: <Icon />, keys: key, words: 'tool drag hand', run: () => lab.setTool(tool === id ? 'look' : id)})),
      {name: growing ? 'Stop growing' : 'Let the hair grow', icon: growing ? <Pause /> : <Play />, keys: 'Space', words: 'time growth play', run: () => growing ? lab.stopGrowing() : void lab.grow()},
      openKinds(now, square).length > 0 && {name: 'Add care on a certain day…', icon: <CalendarPlus />, words: 'event plan wash cut retwist service maintenance', run: () => lab.plan()},
      ...openKinds(now, square).map(({kind, name, help, icon: Icon}) => ({name: `${name} on a certain day…`, icon: <Icon />, quiet: true, words: 'care event plan ' + help, run: () => lab.plan(kind)})),
      {name: playing ? 'Hold the hair still' : 'Let the hair move', icon: <HandHelping />, words: 'physics gravity play motion', run: () => void lab.call(playing ? 'pause' : 'play')},
      {name: 'Head upright', icon: <RotateCcw />, keys: 'R', words: 'tilt turn straight', run: () => void lab.call('straighten')},
    ]],
    ['Look', [
      ...sides.map(([side, name, key]) => ({name, icon: <Eye />, keys: key, words: 'view camera', run: () => lab.face(side)})),
      {name: 'Everything in view', icon: <Focus />, keys: 'F', words: 'fit view camera zoom all', run: () => lab.fit()},
      {name: 'Zoom in', icon: <ZoomIn />, keys: '+', words: 'view camera closer larger', run: () => lab.viewer.zoom(.7)},
      {name: 'Zoom out', icon: <ZoomOut />, keys: '−', words: 'view camera away smaller', run: () => lab.viewer.zoom(1.4)},
      ...layersOf(square).filter(l => l[0] !== shown).map(([layer, name, about]) => ({name: `Show the ${name.toLowerCase()}`, icon: <Eye />, words: 'layer display ' + about, run: () => lab.setLayer(layer)})),
      ...lights.filter(l => l[0] !== state.light).map(([light, name, about]) => ({name: `Light: ${name.toLowerCase()}`, icon: <Lightbulb />, words: 'lamp sun shine studio ' + about, run: () => lab.setView({light})})),
      ...flagsOf(ownHairs, square).map(({flag, name, note, words, invert = false}) => ({name: `${name}: turn ${state[flag] !== invert ? 'off' : 'on'}`, icon: <Eye />, words: note + ' ' + words, run: () => lab.setView({[flag]: !state[flag]})})),
    ]],
    ['Cards', [
      ...panels.filter(p => here.panels.includes(p.name)).map(({name, label, icon: Icon, about}) => ({name: label, icon: <Icon />, words: about, run: () => lab.show(name)})),
      ...(here.panels.includes('tests') ? pages : []).map(({page, name, about, words}) => ({name, icon: <FlaskConical />, card: 'Tests', words: about + ' ' + words, run: () => lab.show('tests', page)})),
    ]],
    ['Settings', [
      growable && !square && {name: `Real hairs only: turn ${ownHairs ? 'off' : 'on'}`, icon: scale, card: 'Hair', words: 'grow engine every hair hole day by day realistic', run: () => { lab.show('hair'); void lab.apply({[switchKey]: !ownHairs}) }},
      !ownHairs && !square && {name: 'Stage', icon: scale, card: 'Hair', words: 'starter budding teen mature rooted age', run: () => lab.show('hair')},
      !square && {name: 'Parting pattern', icon: scale, card: 'Hair', words: 'grid aligned staggered uneven parting', run: () => goToSetting('pattern', 'hair')},
      ...[...settings as Item[], ...living ? scalpSettings as Item[] : [], ...ownHairs || square ? grownRows : [], ...square ? squareSettings as Item[] : []]
        .filter(s => s.key !== 'ageDays' && (square ? !!onSquare(s.key, s.group) : !(ownHairs && grown.without(s.key, s.group)))).map(({key, label, group, help}) => ({name: label, icon: scale, card: labelOf(homeOf(key, group)[0]), words: help, run: () => goToSetting(key, group)})),
      ...(ownHairs || square ? [] : switches as {key: string; label: string; help: string}[]).map(({key, label, help}) => {
        const panel: PanelName = key === 'organicShaft' ? 'hair' : 'growth'
        return {name: label, icon: scale, card: labelOf(panel), words: help, run: () => { lab.show(panel); setTimeout(() => lab.store.set({spotlight: key}), 60) }}
      }),
    ]],
    ['Go to a loc', sections.map(id => ({name: id, icon: <Focus />, words: 'loc section', run: () => void lab.goToLoc(id)}))],
    ['Help', [
      {name: 'How LocLab works', icon: <Keyboard />, words: 'shortcuts keys mouse controls how', run: () => lab.store.set({dialog: 'help'})},
      {name: 'What the model can and can’t tell you', icon: <Info />, words: 'limits sources licences assumptions offline download', run: () => lab.store.set({dialog: 'about'})},
    ]],
  ]
  const groups = entries.map(([group, all]) => ({group, all: all.filter(e => !!e)}))
  const found = groups.flatMap(({group, all}) => all.map(entry => ({group, entry, score: typed ? fit(entry, typed) : 0}))).filter(f => f.score).sort((a, b) => b.score - a.score)
  return (
    <Command loop shouldFilter={false}>
      <CommandInput placeholder="What do you want to do?" value={search} onValueChange={setSearch} />
      <CommandList className="max-h-[min(60dvh,30rem)]">
        {typed ? <CommandGroup>{found.map(({group, entry}) => <Act key={group + entry.card + entry.name} entry={entry} group={group} found />)}</CommandGroup>
          : groups.map(({group, all}) => all.length > 0 && <CommandGroup key={group} heading={group}>{all.filter(e => !e.quiet).map(entry => <Act key={group + entry.card + entry.name} entry={entry} group={group} />)}</CommandGroup>)}
        {typed && !found.length && <p role="status" className="py-6 text-center text-sm">Nothing with that name.</p>}
      </CommandList>
    </Command>
  )
}
