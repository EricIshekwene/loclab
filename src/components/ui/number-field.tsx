// Same look as the shadcn inputs, on Base UI's number field. shadcn has no
// number field of its own yet.
import type { KeyboardEvent } from "react"
import { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field"
import { cn } from "cn"

function NumberField({ className, ...props }: NumberFieldPrimitive.Root.Props) {
  return (
    <NumberFieldPrimitive.Root
      data-slot="number-field"
      className={cn("flex min-w-0 items-center", className)}
      {...props}
    />
  )
}

// Base UI takes a typed number when the field is left. Enter means the same: on
// a phone it also puts the keyboard away. Until something else is typed the
// field is `done`: a step back then means the setting, not the typing. In a
// form Enter goes on to send it, with the number that was typed.
function take(event: KeyboardEvent<HTMLInputElement>) {
  const field = event.currentTarget
  if (event.key !== "Enter") return
  field.blur()
  if (!field.form && matchMedia("(pointer: coarse)").matches) return
  field.focus()
  field.dataset.done = ""
}

function NumberFieldInput({ className, onKeyDown, ...props }: Omit<NumberFieldPrimitive.Input.Props, "className"> & { className?: string }) {
  return (
    <NumberFieldPrimitive.Input
      data-slot="number-field-input"
      onKeyDown={(event) => { onKeyDown?.(event); take(event) }}
      onInput={(event) => { delete event.currentTarget.dataset.done }}
      onBlur={(event) => { delete event.currentTarget.dataset.done }}
      className={cn(
        "tabular h-9 w-full min-w-0 rounded-4xl border border-input bg-card px-3 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { NumberField, NumberFieldInput }
