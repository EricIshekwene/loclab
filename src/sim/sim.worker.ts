import {attachSim} from './attach-sim'

// A message to itself lets waiting requests in between two steps. Two things can take such a break at the same time.
const {port1, port2} = new MessageChannel(), paused: (() => void)[] = []
port1.onmessage = () => paused.shift()?.()
attachSim(self as any, () => new Promise(resolve => { paused.push(resolve); port2.postMessage(0) }))
