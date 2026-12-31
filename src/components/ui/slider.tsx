import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "cn"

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
  const current = value ?? defaultValue
  const _values = Array.isArray(current)
    ? current
    : current === undefined
      ? [min, max]
      : [current]

  return (
    <SliderPrimitive.Root
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-horizontal:h-5 pointer-coarse:data-horizontal:h-9 data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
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
