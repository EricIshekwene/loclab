import {createRoot} from 'react-dom/client'
import {App} from './app'
import {lab} from './state/lab'
import {startFrom} from './state/links'
import './index.css'

const start = startFrom(location, document.documentElement.dataset.view)
if (start.panel) lab.show(start.panel, start.page)
createRoot(document.getElementById('root')!).render(<App start={start} />)
if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) Object.assign(window, {lab})
