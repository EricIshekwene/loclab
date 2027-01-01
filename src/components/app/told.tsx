// An explanation in a card: one short sentence, and "More" for whoever wants to know the rest. That opens right here, so
// nobody has to follow it to another place. After Laravel Cloud, which ends such a line with "Learn more".
import {useState, type ReactNode} from 'react'
import {cn} from 'cn'
import {split} from '@/state/short'

/** `text` begins with the short sentence. `children` is what else there is to know, after the rest of the text. `about` names the thing for a screen reader. */
export function Told({text, about, children, className, onMore}: {text: string; about: string; children?: ReactNode; className?: string; onMore?(): void}) {
  const {main, rest} = split(text), [all, setAll] = useState(false)
  return (
    <div className={cn('grid gap-1.5 text-xs leading-relaxed', className)}>
      <p><span data-main="">{main}</span>{(rest || children) && <> <button type="button" aria-expanded={all} aria-label={`${all ? 'Less' : 'More'} about ${about}`} data-hint="beside" onClick={() => { onMore?.(); setAll(!all) }}
        className="rounded-sm whitespace-nowrap text-muted-foreground underline decoration-edge/60 underline-offset-3 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:px-1 pointer-coarse:py-2">{all ? 'Less' : 'More'}</button></>}</p>
      {all && <>{rest && <p className="text-muted-foreground">{rest}</p>}{children}</>}
    </div>
  )
}
