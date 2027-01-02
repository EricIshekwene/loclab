// A setting that was searched for comes into view and lights up for a moment.
import {useEffect, useRef} from 'react'
import {lab, useLab} from '@/state/lab'
import {reveal} from './reveal'

export function useSpotlight(name?: string) {
  const bright = useLab(s => !!name && s.spotlight === name), row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!bright) return
    reveal(row.current, 'middle')
    row.current?.querySelector<HTMLElement>('input[type=range], [role=switch], button')?.focus({preventScroll: true})
    // On a phone the card gets smaller while hair is made. What is lit stays in the middle of it.
    const card = row.current?.closest('.scroller'), room = new ResizeObserver(() => reveal(row.current, 'middle')), timer = setTimeout(() => lab.store.set({spotlight: ''}), 2200)
    if (card) room.observe(card)
    return () => { clearTimeout(timer); room.disconnect() }
  }, [bright])
  return {bright, row}
}
