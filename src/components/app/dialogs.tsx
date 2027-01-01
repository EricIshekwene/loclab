import {useState, type MouseEvent, type ReactNode} from 'react'
import {patterns, stageDiameters, stageLengths, stages} from '#lab/settings.js'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Kbd} from '@/components/ui/kbd'
import {keys} from '@/state/keys'
import {lab, useLab, useSettings} from '@/state/lab'
import {reading} from '@/state/reading'
import {Ask} from './ask'
import {StageMark} from './marks'
import {itemOf, LockButton} from './setting-row'
import {Note} from './stats'
import {byFinger} from './use-screen'

const close = () => lab.store.set({dialog: ''})
// An offline file carries the licences inside.
function licences(e: MouseEvent) {
  const inside = document.getElementById('licences')?.textContent
  if (inside) { e.preventDefault(); window.open(URL.createObjectURL(new Blob([inside], {type: 'text/plain;charset=utf-8'}))) }
}
// `plain`: it holds words only. Then the arrow keys have to reach them, so they take the focus themselves.
function Box({name, title, text, wide = false, plain = false, children}: {name: string; title: string; text: string; wide?: boolean; plain?: boolean; children: ReactNode}) {
  const open = useLab(s => s.dialog === name)
  return (
    <Dialog open={open} onOpenChange={on => { if (!on) close() }}>
      {/* The title and the cross stay while the text below them scrolls. */}
      <DialogContent className={(wide ? 'sm:max-w-xl' : 'sm:max-w-lg') + ' max-h-[88dvh] grid-rows-[auto_minmax(0,1fr)]'}>
        <DialogHeader className="pr-8"><DialogTitle className="text-lg">{title}</DialogTitle><DialogDescription>{text}</DialogDescription></DialogHeader>
        <div {...plain && {tabIndex: 0, role: 'group', 'aria-label': title}} className="scroller -mx-6 -mb-6 grid gap-6 overflow-y-auto overscroll-contain rounded-b-3xl px-6 pb-6 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset">{children}</div>
      </DialogContent>
    </Dialog>
  )
}

// Full detail on demand can take more memory than a small device has.
function Finest() {
  const open = useLab(s => s.dialog === 'finest'), size = open ? lab.viewer.hair.fullBytes / 1e9 : 0
  return (
    <Ask open={open} title="Draw every point of every hair?" yes="Draw it" onYes={() => lab.setView({finest: true}, true)} onClose={close}>
      <p>All the hair of this case takes about {size.toFixed(1)} GB of memory. Turning the view can become slow, and on a small device the page may stop.</p>
      <p>LocLab already does this by itself for locs that you look at from close by, and for saved pictures.</p>
    </Ask>
  )
}

// What Randomize keeps. Who unlocks something still sees it here, so that nothing moves under the hand.
function Locks() {
  const [keys] = useState(() => lab.case?.locks ?? []), settings = useSettings()
  const named: Record<string, [string, string[]]> = {stage: ['Stage', stages], pattern: ['Parting pattern', patterns]}
  if (!keys.length) return <Note>Nothing is locked. Randomize draws every value anew. The lock beside a setting keeps it.</Note>
  return <>
    <ul className="scroller -mx-2 grid max-h-[min(50dvh,24rem)] overflow-y-auto">
      {keys.map(key => {
        const item = itemOf(key), value = Number(settings[key] ?? 0), [label, options] = named[key] ?? [item.label, item.options]
        return <li key={key} className="flex items-center gap-3 rounded-2xl px-2 py-1 hover:bg-muted">
          <span className="flex-1 text-pretty">{label}</span><span className="tabular text-muted-foreground">{options ? options[value] : reading(item).text(value)}</span><LockButton name={key} label={label} />
        </li>
      })}
    </ul>
    <Button variant="secondary" onClick={() => void lab.call('lockAll', false)} hint="Randomize then changes all of them">Unlock all</Button>
  </>
}

export function Dialogs() {
  const finger = byFinger()
  const begin = (stage: number, everything = false) => { close(); void lab.offer('A new head. Your old case is one undo away.', lab.act('Making the head', 'loadPreset', stage, everything).then(() => lab.face('threeQuarter'))) }
  return <>
    <Finest />
    <Box name="new" title="New head" text="Pick how far the locs have come. Every other setting goes back to its usual value for that stage." wide>
      <div className="grid grid-cols-5 gap-2 max-sm:grid-cols-3">
        {(stages as string[]).map((name, i) => (
          <button key={name} type="button" onClick={() => begin(i)} className="grid justify-items-center gap-1 rounded-2xl bg-muted px-1 pt-4 pb-3 text-sm font-medium outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <StageMark stage={i} style={{height: 64, width: 32}} />{name}<span className="tabular text-[11px] font-normal text-muted-foreground">{(stageLengths as number[])[i]} mm · {(stageDiameters as number[])[i]} mm</span>
          </button>
        ))}
      </div>
      <Button variant="secondary" onClick={() => begin(3, true)} hint="The head that LocLab opens with">Back to the very first case</Button>
    </Box>
    <Box name="locks" title="Locked settings" text="Randomize keeps these values. A new head starts with gravity, the weight and stiffness of a loc, the shape of the head, and the hand and its tools locked, because those are conditions of a test.">
      <Locks />
    </Box>
    <Box plain name="help" title="How LocLab works" text="The head is always in the middle. Everything you change shows on it.">
      <ul className="grid gap-2 leading-relaxed">
        <li><b className="font-semibold">Look around.</b> {finger ? 'Turn with one finger. Zoom and shift with two.' : 'Drag to turn, scroll or pinch to zoom, drag with the right button or two fingers to shift.'} The model turns around its middle, and close up around the spot in front of you. You can also drag the small axes at the top right, or {finger ? 'tap' : 'click'} one of them. {finger ? 'Tap twice' : 'Double-click'} to go closer to a spot.</li>
        <li><b className="font-semibold">Work on a loc.</b> {finger ? 'Tap' : 'Click'} it to see its name and size.</li>
        <li><b className="font-semibold">Ask what something does.</b> {finger ? 'Keep a finger on a button for a moment. For a setting, tap its name.' : 'Rest the mouse on a button or on the name of a setting.'}</li>
        <li><b className="font-semibold">Switch real physics on.</b> The hair hangs still until you press the round play button. Then drag a loc to pull it, or choose “Turn the head”, and the hair swings along. In Two locs and Scalp you can pull single hairs too.</li>
        <li><b className="font-semibold">Let it grow.</b> Drag along the time track, or {finger ? 'tap' : 'click'} the day to type a time or to watch the hair grow.</li>
        <li><b className="font-semibold">Make another head by chance.</b> Lock what should stay the same, then press Randomize.</li>
        <li><b className="font-semibold">Keep your case.</b> A case is the head with everything that you have set and done. This browser remembers the last one. “Save this case” in the menu puts it into a file.</li>
        <li><b className="font-semibold">Names of the locs.</b> L and R are the left and the right side as you see the face. The first number counts from the middle outward, the second from the forehead back.</li>
      </ul>
      {!finger && <dl className="grid gap-1.5 border-t border-line pt-4">
        {[[lab.keyName + 'K', 'Search everything'], [lab.keyName + 'Z', 'Undo'], [lab.keyName + 'Y', 'Redo'], ...keys].map(([key, what]) => (
          <div key={what} className="flex items-center gap-3"><dt className="flex w-28 shrink-0 gap-1">{key.split(' ').length > 1 && key.length < 12 ? key.split(' ').map(k => <Kbd key={k}>{k}</Kbd>) : <Kbd>{key}</Kbd>}</dt><dd className="text-muted-foreground">{what}</dd></div>
        ))}
      </dl>}
    </Box>
    <Box plain name="about" title="What the model can and can’t tell you" text="LocLab simulates locs on a head, so that ideas for their care can be tried on many kinds of locs before they reach a person.">
      <div className="grid gap-3 leading-relaxed text-muted-foreground">
        <p><b className="font-semibold text-foreground">Measured.</b> Growth rates, hairs per cm² and the share of resting hairs come from published studies of scalp hair. Each of these settings names its source.</p>
        <p><b className="font-semibold text-foreground">Estimated.</b> How quickly hair locks, loosens and marries, and how stiff and heavy a loc is. Nobody has measured these on real locs yet. They carry the mark “est.”.</p>
        <p><b className="font-semibold text-foreground">Not shown.</b> A clean part, a pull or a test here is not proof that something is safe on a person. The model does not find knots, and it marks no crossing as solved.</p>
        <p><b className="font-semibold text-foreground">Drawn, not simulated.</b> With “Real hairs only” in the Hair card, every line on the locs is a hair of the simulator. Hairs too deep inside to be seen are left out, and from far away every second hair is drawn, a little wider. Without it, the small curls on the surface are a painted texture, which “What to show” (press V) can hide. Whether one hair lies in the shadow of another is decided by chance, with the right share. Hair that hangs still is a line in balance, worked out once for each loc; real physics starts from it. The foot of the bust is only drawn, and hair doesn’t touch it.</p>
        <p><b className="font-semibold text-foreground">Not right yet.</b> Locs of real hairs end in tips that are too pointed, and short ones stand in a bend that was drawn for them instead of hanging by their weight. Their single hairs can’t be pulled or picked yet. On the full head a few locs come to rest a little beside their old place after a touch, and a soaked loc 25 cm long falls over. A hand can’t hold a loc closer than 15 mm to the skin.</p>
        <p className="border-t border-line pt-3">Works without internet: <a className="underline underline-offset-2 hover:text-primary" href="https://github.com/EricIshekwene/loclab/raw/refs/heads/main/LocLab.html">full head</a> and <a className="underline underline-offset-2 hover:text-primary" href="https://github.com/EricIshekwene/loclab/raw/refs/heads/main/TwoLocs.html">two locs</a> as one file each. LocLab is built with <a className="underline underline-offset-2 hover:text-primary" href="/licences.txt" target="_blank" rel="noreferrer" onClick={licences}>the free work of others</a>.</p>
      </div>
    </Box>
  </>
}
