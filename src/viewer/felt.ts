// The picture of felted hair: the surface of a loc that is not made of its own hairs,
// and what one sees between the ends where a loc is cut. It is painted once, in a
// worker, when the first of them is shown.
import * as THREE from 'three'
import {Hired} from '@/sim/hire'
import {feltMm, feltSize} from '../../lab/felt.js'
import {frameUniforms} from './hair-materials'
import PaintWorker from './scalp-shade.worker?worker'

let ready = false, asked = false
export const feltReady = () => ready
export const feltComes = () => asked && !ready

export function loadFelt(anisotropy: number, done: () => void) {
  if (asked) return
  asked = true
  const painter = new Hired({
    make: () => new PaintWorker({name: 'felt'}),
    brief: worker => {
      worker.onmessage = ({data}: MessageEvent<Uint8Array<ArrayBuffer>>) => {
        painter.end()
        const t = new THREE.DataTexture(data, feltSize, feltSize, THREE.RGBAFormat)
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
        t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true
        frameUniforms.uFelt.value = t; ready = true
        done()
      }
      worker.postMessage('felt')
    },
    // Then the surface stays smooth.
    gone: () => { asked = false },
  })
}

// How often the picture repeats around and along a loc, and where it starts.
export const feltOn = (radius: number, length: number, row: number, out: THREE.Vector4) =>
  out.set(Math.max(1, Math.round(2 * Math.PI * radius / feltMm)), length / feltMm, row * .618034 % 1, row * .381966 % 1)
