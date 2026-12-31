// If a part of the interface fails, the head and the other parts stay.
import {Component, type ReactNode} from 'react'
import {Button} from '@/components/ui/button'

export class Guard extends Component<{children: ReactNode; className?: string}, {error: Error | null}> {
  override state = {error: null as Error | null}
  static getDerivedStateFromError(error: Error) { return {error} }
  override componentDidCatch(error: Error) { console.error(error) }
  override render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className={'floating pointer-events-auto flex max-w-84 items-center gap-3 rounded-[22px] px-4 py-3 text-sm ' + (this.props.className ?? '')}>
        <span className="flex-1">This part stopped working.</span><Button size="sm" variant="secondary" onClick={() => this.setState({error: null})}>Try again</Button>
      </div>
    )
  }
}
