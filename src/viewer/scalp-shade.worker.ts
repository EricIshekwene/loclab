import {softened} from '../../lab/scalp-shade.js'

onmessage = ({data}) => { const map = softened(data); postMessage(map, {transfer: [map.buffer]}) }
