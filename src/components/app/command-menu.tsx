// Everything in one place, by name. Opens from the LocLab button or a key.
import type {ReactNode} from 'react'
import {
  Camera, Clapperboard, CornerUpLeft, CornerUpRight, Dices, Eye, FlaskConical, FolderOpen, Focus, GitCompareArrows, HandHelping, Info, Keyboard, Pause, Play, Replace, RotateCcw, Save, ScanFace, SlidersHorizontal, Sprout, Tornado, ZoomIn, ZoomOut,
} from 'lucide-react'
import {scalpSettings, settings, switches} from '#lab/settings.js'
import {Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut} from '@/components/ui/command'
import {cardOf, useLiving} from '@/panels/scalp'
import {flags, layers} from '@/panels/show'
import {pages} from '@/panels/tests'
import {tools} from '@/panels/tools'
import {chooseFile, saveCase, saveMotion, savePicture} from '@/state/files'
import {lab, useCase, useLab, type PanelName} from '@/state/lab'
import type {Direction} from '@/viewer/camera'
import {viewOf, views} from '@/state/views'
import {panels} from './rail'
import type {Item} from './setting-row'
import {command} from './top-bar'

const homes: Record<string, [PanelName, string?]> = {hair: ['hair'], vary: ['hair'], head: ['head'], motion: ['tools'], material: ['tools'], growth: ['growth'], crossing: ['tests', 'crossing']}
const sides: [Direction, string, string][] = [['front', 'Front', '1'], ['crown', 'Crown', '2'], ['back', 'Back', '3'], ['left', 'Left side', '4'], ['right', 'Right side', '5'], ['threeQuarter', 'Three-quarter view', '0']]
// Retwist and separation days are set where they happen, on the time track.
const careDays = new Set(['serviceDay', 'separationDay', 'capture'])

export function goToSetting(key: string, group: string) {
  const [panel, page = ''] = group === 'scalp' ? [cardOf(key)] : homes[group] ?? ['hair']
  lab.show(careDays.has(key) ? 'growth' : panel, page)
  if (!careDays.has(key)) setTimeout(() => lab.store.set({spotlight: key}), 60)
}

function Act({icon, children, keys, words = '', run}: {icon: ReactNode; children: string; keys?: string; words?: string; run(): void}) {
  return (
    <CommandItem value={children + ' ' + words} onSelect={() => { lab.store.set({menu: false}); run() }}>{icon}<span className="truncate">{children}</span>{keys && <CommandShortcut>{keys}</CommandShortcut>}</CommandItem>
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
  const growing = useLab(s => s.growing), playing = useCase(c => c.playing), undo = useCase(c => c.canUndo), redo = useCase(c => c.canRedo), baseline = useCase(c => c.baseline), sections = useCase(c => c.sections) ?? [], living = useLiving()
  const together = useLab(s => s.together), state = useLab(s => s), here = viewOf(state.workspace), {tool, layer: shown} = state
  return (
    <Command loop>
      <CommandInput placeholder="What do you want to do?" />
      <CommandList className="max-h-[min(60dvh,30rem)]">
        <CommandEmpty>Nothing with that name.</CommandEmpty>
        <CommandGroup heading="This case">
          <Act icon={<Sprout />} words="start over reset preset stage starter budding teen mature rooted" run={() => lab.store.set({dialog: 'new'})}>New head…</Act>
          <Act icon={<FolderOpen />} words="load file json study" run={chooseFile}>Open a file…</Act>
          <Act icon={<Save />} words="file json download export" run={() => void saveCase()}>Save this case</Act>
          <Act icon={<Camera />} words="png image screenshot photo" run={() => void savePicture()}>Save a picture</Act>
          <Act icon={<Clapperboard />} words="recording replay" run={() => void saveMotion()}>Save the last motion</Act>
          <Act icon={<Dices />} words="random shuffle chance seed" run={() => void lab.randomize()}>Randomize</Act>
          {undo && <Act icon={<CornerUpLeft />} keys={command + 'Z'} run={() => lab.undo()}>Undo</Act>}
          {redo && <Act icon={<CornerUpRight />} keys={command + '⇧Z'} run={() => lab.redo()}>Redo</Act>}
          <Act icon={<GitCompareArrows />} words="baseline compare a b" run={() => void lab.keepBaseline()}>Keep this case to compare with</Act>
          {baseline && <Act icon={<Replace />} words="baseline swap a b" run={() => void lab.act('Changing over', 'swapBaseline')}>Change over to the kept case</Act>}
          <Act icon={<SlidersHorizontal />} words="edit batch several" run={() => { lab.collect(!together); lab.show('hair') }}>{together ? 'Apply each change at once' : 'Apply changes together'}</Act>
        </CommandGroup>
        <CommandGroup heading="View">
          {views.filter(v => v.view !== here.view).map(({view, name, about, words}) => <Act key={view} icon={<ScanFace />} words={about + ' ' + words} run={() => void lab.open(view)}>{name}</Act>)}
          <Act icon={<Eye />} keys="V" words="eye display options layers shadows grid" run={() => lab.show('show')}>What to show…</Act>
        </CommandGroup>
        <CommandGroup heading="Do">
          {tools.filter(t => here.tools.includes(t.tool)).map(({tool: id, name, key, icon: Icon}) => <Act key={id} icon={<Icon />} keys={key} words="tool drag hand" run={() => lab.setTool(tool === id ? 'look' : id)}>{tool === id ? name + ': stop' : name}</Act>)}
          <Act icon={growing ? <Pause /> : <Play />} keys="Space" words="time growth" run={() => growing ? lab.stopGrowing() : void lab.grow()}>{growing ? 'Stop growing' : 'Let the hair grow'}</Act>
          <Act icon={<Tornado />} words="care service maintenance" run={() => lab.retwistNow()}>Retwist on this day</Act>
          <Act icon={<HandHelping />} words="physics gravity play" run={() => void lab.call(playing ? 'pause' : 'play')}>{playing ? 'Hold the hair still' : 'Let the hair move'}</Act>
          <Act icon={<RotateCcw />} keys="R" words="tilt" run={() => void lab.call('straighten')}>Head upright</Act>
        </CommandGroup>
        <CommandGroup heading="Look">
          {sides.map(([side, name, key]) => <Act key={side} icon={<Eye />} keys={key} words="view camera" run={() => lab.face(side)}>{name}</Act>)}
          <Act icon={<Focus />} keys="F" words="view camera zoom all" run={() => lab.fit()}>Everything in view</Act>
          <Act icon={<ZoomIn />} keys="+" words="view camera closer larger" run={() => lab.viewer.zoom(.7)}>Zoom in</Act>
          <Act icon={<ZoomOut />} keys="−" words="view camera away smaller" run={() => lab.viewer.zoom(1.4)}>Zoom out</Act>
          {layers.filter(l => l[0] !== shown).map(([layer, name, about]) => <Act key={layer} icon={<Eye />} words={'layer display ' + about} run={() => lab.setLayer(layer)}>{`Show the ${name.toLowerCase()}`}</Act>)}
          {flags.map(({flag, name, note, words, invert = false}) => <Act key={flag} icon={<Eye />} words={note + ' ' + words} run={() => lab.setView({[flag]: !state[flag]})}>{`${name}: turn ${state[flag] !== invert ? 'off' : 'on'}`}</Act>)}
        </CommandGroup>
        <CommandGroup heading="Cards">
          {panels.map(({name, label, icon: Icon, about}) => <Act key={name} icon={<Icon />} words={about} run={() => lab.show(name)}>{label}</Act>)}
          {pages.map(({page, name, about, words}) => <Act key={page} icon={<FlaskConical />} words={about + ' ' + words} run={() => lab.show('tests', page)}>{name}</Act>)}
        </CommandGroup>
        <CommandGroup heading="Settings">
          <Act icon={<SlidersHorizontal />} words="starter budding teen mature rooted age" run={() => lab.show('hair')}>Stage</Act>
          <Act icon={<SlidersHorizontal />} words="grid aligned staggered uneven parting" run={() => goToSetting('pattern', 'hair')}>Parting pattern</Act>
          {[...settings as Item[], ...living ? scalpSettings as Item[] : []].filter(s => s.key !== 'ageDays').map(({key, label, group, help}) => (
            <Act key={key} icon={<SlidersHorizontal />} words={help} run={() => goToSetting(key, group)}>{label}</Act>
          ))}
          {(switches as {key: string; label: string; help: string}[]).map(({key, label, help}) => (
            <Act key={key} icon={<SlidersHorizontal />} words={help} run={() => { lab.show(key === 'organicShaft' ? 'hair' : 'growth'); setTimeout(() => lab.store.set({spotlight: key}), 60) }}>{label}</Act>
          ))}
        </CommandGroup>
        <CommandGroup heading="Go to a loc">
          {sections.map(id => <Act key={id} icon={<Focus />} words="loc section" run={() => void lab.goToLoc(id)}>{id}</Act>)}
        </CommandGroup>
        <CommandGroup heading="Help">
          <Act icon={<Keyboard />} words="shortcuts keys mouse controls how" run={() => lab.store.set({dialog: 'help'})}>How LocLab works</Act>
          <Act icon={<Info />} words="limits sources licences assumptions offline download" run={() => lab.store.set({dialog: 'about'})}>What the model can and can’t tell you</Act>
        </CommandGroup>
      </CommandList>
    </Command>
  )
}
