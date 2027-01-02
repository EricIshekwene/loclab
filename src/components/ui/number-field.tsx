// A number to type, on shadcn's input. shadcn has no field for numbers yet, and
// the one of Base UI takes every comma for a sign between thousands and changes
// a number that is too large without a word.
import { useRef, useState, type ComponentProps, type KeyboardEvent } from "react"
import { cn } from "cn"
import { fitNumber, plainNumber, readNumber, withUnit, type Limits } from "@/state/typed"
import { Hint } from "@/components/app/hint"
import { Input } from "./input"

interface NumberFieldProps extends Omit<ComponentProps<"input">, "value" | "type" | keyof Limits | "step">, Limits {
  value: number | null
  // The finished number: after Enter, when the field is left, or from the arrow keys.
  set(value: number | null): void
  // Every number on the way there, for what follows the typing.
  typing?(value: number | null): void
  // Why it is another number than was typed, or nothing. `to` is the number that it becomes.
  say?(why: string, to?: number): void
  // One press of an arrow key. `grid` is what a typed number is rounded to.
  step?: number
  // Nothing is an answer as well.
  optional?: boolean
  // Reads what is more than a number, such as a time with its unit. Null leaves it to the usual rules.
  read?(text: string): number | null
  // What a zero stands for, when it is no amount.
  zero?: string
  // What the number is for, on hover.
  hint?: string
}

const keys: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }

function NumberField({
  value,
  set,
  typing,
  say,
  min,
  max,
  grid,
  unit,
  digits,
  step = 1,
  optional = false,
  read,
  zero,
  hint,
  className,
  onKeyDown,
  onFocus,
  onBlur,
  ...props
}: NumberFieldProps) {
  const limits = { min, max, grid, unit, digits }, numberIn = (text: string) => read?.(text) ?? readNumber(text, limits)
  // What stands in the field while someone types. Keys can come faster than pictures.
  const [text, setText] = useState<string | null>(null)
  const typed = useRef<string | null>(null)
  const write = (next: string | null) => { typed.current = next; setText(next) }

  // Both tell whether the number was taken as it was typed.
  function take(next: number) {
    const { value: fitting, why } = fitNumber(next, limits)
    say?.(why, fitting)
    if (fitting !== value) set(fitting)
    return !why
  }
  function finish() {
    const words = typed.current?.trim()
    if (words === undefined) return true
    write(null)
    if (!words) { if (optional && value !== null) set(null); return true }
    const number = numberIn(words)
    if (number !== null) return take(number)
    say?.(`“${words.slice(0, 24)}” is not a number.`)
    return false
  }
  function press(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event)
    const field = event.currentTarget, way = keys[event.key], undo = (event.ctrlKey || event.metaKey) && !event.altKey ? event.key.toLowerCase() : ""
    if (way && !event.altKey && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      const from = (typed.current === null ? null : numberIn(typed.current)) ?? value ?? min ?? 0
      write(null)
      take(Number((from + way * step * (event.shiftKey && Math.abs(way) === 1 ? 10 : 1)).toFixed(9)))
    } else if (event.key === "Escape" && typed.current !== null && numberIn(typed.current) !== value) {
      // The first press only takes back what was typed.
      event.stopPropagation()
      write(null); say?.(""); typing?.(value)
    } else if (typed.current !== null && (undo === "z" || undo === "y")) {
      // The browser would bring back what stood here several numbers ago, and then go on in another field. One press takes
      // the typing back, and every one after it is for LocLab's own steps.
      event.preventDefault()
      if (undo === "y" || event.shiftKey) return event.stopPropagation()
      if (numberIn(typed.current) !== value) event.stopPropagation()
      write(null); say?.(""); typing?.(value)
    } else if (event.key === "Enter") {
      // A form is only sent with what was really typed.
      if (!finish()) event.preventDefault()
      // The number is done. The next key is for LocLab again, as in other programs for models: a 1 shows the front and is
      // no new number. Tab still goes on from here, and on a phone this puts the keyboard away.
      if (!field.form) field.blur()
      else requestAnimationFrame(() => { if (document.activeElement === field && typed.current === null) field.select() })
    }
  }
  const input = (
    <Input
      {...props}
      data-slot="number-field"
      data-typing={text !== null || undefined}
      role="spinbutton"
      inputMode={min !== undefined && min >= 0 ? "decimal" : "text"}
      enterKeyHint="done"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value ?? undefined}
      aria-valuetext={value === null ? undefined : value === 0 && zero ? zero : withUnit(value, limits)}
      value={text ?? (value === null ? "" : plainNumber(value, digits))}
      onChange={(event) => {
        const next = event.target.value, number = numberIn(next)
        write(next); say?.("")
        if (number !== null || (optional && !next.trim())) typing?.(number)
      }}
      onBlur={(event) => { finish(); onBlur?.(event) }}
      onKeyDown={press}
      onFocus={(event) => { event.currentTarget.select(); onFocus?.(event) }}
      className={cn("tabular rounded-lg", className)}
    />
  )
  return hint ? <Hint text={hint} side="top">{input}</Hint> : input
}

export { NumberField }
