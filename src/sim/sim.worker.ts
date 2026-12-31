import {attachSim} from './attach-sim'

// A message to itself lets waiting requests in between two steps.
const {port1, port2} = new MessageChannel()
let resume: (() => void) | null = null
port1.onmessage = () => { const go = resume; resume = null; go?.() }
attachSim(self as any, () => new Promise(resolve => { resume = resolve; port2.postMessage(0) }))
