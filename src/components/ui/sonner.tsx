import { Toaster as Sonner, type ToasterProps } from "sonner"
import { TriangleAlertIcon, XIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"

const own = cn(buttonVariants({ variant: "secondary", size: "sm" }), "pointer-coarse:px-4")

// Messages look like every other card of LocLab, with its letters and its buttons.
const Toaster = ({ ...props }: ToasterProps) => (
  <Sonner
    theme="light"
    icons={{ warning: <TriangleAlertIcon className="size-4" />, close: <XIcon className="size-4" /> }}
    style={{ fontFamily: "inherit" }}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast: "floating flex w-(--width) items-center gap-1.5 rounded-[22px] py-2 pr-2 pl-4 text-[13px] leading-snug",
        icon: "mr-1 shrink-0 text-primary",
        content: "min-w-0 flex-1 py-1 pr-1.5",
        title: "text-pretty",
        actionButton: own,
        cancelButton: own,
        closeButton: cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "order-last"),
      },
    }}
    {...props}
  />
)

export { Toaster }
