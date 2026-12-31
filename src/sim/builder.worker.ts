import {attachBuilder} from './attach-builder'

const {port1, port2} = new MessageChannel()
let resume: (() => void) | null = null
port1.onmessage = () => { const go = resume; resume = null; go?.() }
attachBuilder(self as any, () => new Promise(resolve => { resume = resolve; port2.postMessage(0) }))
