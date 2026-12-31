// The tool in the hand, as long as its card is closed. A drag then does
// something else than turning the view, so that has to be in sight.
import {X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {tools} from '@/panels/tools'
import {lab, useLab} from '@/state/lab'

export function ToolPill() {
  const tool = useLab(s => s.tool), open = useLab(s => s.panel === 'tools'), item = tools.find(t => t.tool === tool)
  if (!item || open) return null
  const {name, help, icon: Icon} = item
  return (
    <div role="status" title={help} className="floating pointer-events-auto flex h-9 animate-in items-center gap-2 rounded-full pr-1 pl-3 text-[13px] font-medium fade-in-0 slide-in-from-top-1">
      <Icon className="size-4 text-primary" strokeWidth={1.8} aria-hidden />{name}
      <Button variant="ghost" size="icon-xs" className="rounded-full pointer-coarse:size-9" onClick={() => lab.setTool('look')} aria-label="Put this tool down"><X /></Button>
    </div>
  )
}
