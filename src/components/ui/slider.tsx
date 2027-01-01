import { useEffect, useRef } from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "cn"

// A finger that scrolls a card often starts on a slider. So a touch belongs to
// the slider only once it has gone sideways, or when it was a tap. Before that
// nothing changes and the browser may scroll with it.
const sideways = 6
function useSideways() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current!, over = new AbortController(), { signal } = over
    let from: PointerEvent | null = null, handing = false
    // Base UI gets the press now, as if it had just happened.
    const hand = (type: string, to: EventTarget, pointerId: number) => {
      const { pointerType, clientX, clientY } = from!
      handing = true
      to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, isPrimary: true, button: 0, buttons: type === "pointerdown" ? 1 : 0, pointerId, pointerType, clientX, clientY }))
      handing = false
    }
    el.addEventListener("pointerdown", (e) => {
      if (handing || e.pointerType !== "touch") return
      e.stopPropagation()
      from = e.isPrimary ? e : null
    }, { capture: true, signal })
    el.addEventListener("touchstart", (e) => e.stopPropagation(), { capture: true, passive: true, signal })
    window.addEventListener("pointermove", (e) => {
      if (!from || e.pointerId !== from.pointerId) return
      const x = Math.abs(e.clientX - from.clientX), y = Math.abs(e.clientY - from.clientY)
      if (x < sideways && y < sideways) return
      if (x > y) hand("pointerdown", from.target!, from.pointerId)
      from = null
    }, { signal })
    window.addEventListener("pointerup", (e) => {
      if (!from || handing || e.pointerId !== from.pointerId) return
      hand("pointerdown", from.target!, 0)
      hand("pointerup", document, 0)
      from = null
    }, { signal })
    window.addEventListener("pointercancel", () => { from = null }, { signal })
    return () => over.abort()
  }, [])
  return root
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  "aria-label": label,
  says,
  ...props
}: SliderPrimitive.Root.Props & { says?: (value: number) => string }) {
  const root = useSideways()
  const current = value ?? defaultValue
  const _values = Array.isArray(current)
    ? current
    : current === undefined
      ? [min, max]
      : [current]

  return (
    <SliderPrimitive.Root
      ref={root}
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-pan-y items-center select-none data-horizontal:h-5 pointer-coarse:data-horizontal:h-9 data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative grow overflow-hidden rounded-full bg-line select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-primary select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        {Array.from({ length: _values.length }, (_, index) => (
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            key={index}
            aria-label={label}
            getAriaValueText={says && ((_, value) => says(value))}
            className="relative block size-3.5 shrink-0 rounded-full border border-primary bg-card shadow-xs ring-ring/30 transition-[box-shadow] select-none after:absolute after:-inset-2 hover:ring-4 focus-visible:outline-hidden active:ring-6 has-focus-visible:ring-4 has-focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:size-5"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
