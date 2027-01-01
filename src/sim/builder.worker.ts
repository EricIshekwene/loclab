import {attachBuilder} from './attach-builder'

// A message to itself lets waiting requests in between two sections.
const {port1, port2} = new MessageChannel(), paused: (() => void)[] = []
port1.onmessage = () => paused.shift()?.()
attachBuilder(self as any, () => new Promise(resolve => { paused.push(resolve); port2.postMessage(0) }))
