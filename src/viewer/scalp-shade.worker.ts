import {felt} from '../../lab/felt.js'
import {softened} from '../../lab/scalp-shade.js'

onmessage = ({data}) => { const map = data === 'felt' ? felt() : softened(data); postMessage(map, {transfer: [map.buffer]}) }
