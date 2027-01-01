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
    const timer = setTimeout(() => lab.store.set({spotlight: ''}), 2200)
    return () => clearTimeout(timer)
  }, [bright])
  return {bright, row}
}
