// Hair that lies close over the scalp keeps light away from it. Every loc
// brings a small map of its own share. This adds them up, softens the result
// and hands it to the skin. The sums run in a worker.
import * as THREE from 'three'
import {shadeSize} from '../../lab/section.js'
import type {Section} from './section'
import {shadeUniforms} from './skin'
import ShadeWorker from './scalp-shade.worker?worker'

type Tile = NonNullable<Section['shade']>

export class ScalpShade {
  private readonly texture = new THREE.DataTexture(new Uint8Array(shadeSize * shadeSize), shadeSize, shadeSize, THREE.RedFormat)
  private readonly worker = new ShadeWorker({name: 'scalp shade'})
  private busy = false
  private next: Tile[] | null = null
  onchange: (() => void) | null = null

  constructor() {
    const t = this.texture
    t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
    t.unpackAlignment = 1
    shadeUniforms.uShade.value = t
    this.worker.onmessage = ({data}: MessageEvent<Uint8Array>) => {
      this.busy = false
      t.image.data = data as Uint8Array<ArrayBuffer>
      t.needsUpdate = true
      shadeUniforms.uShaded.value = true
      this.onchange?.()
      if (this.next) { const tiles = this.next; this.next = null; this.set(tiles) }
    }
  }
  get settled() { return !this.busy && !this.next }
  // An empty list turns the shading off, as for old cases without real roots.
  set(tiles: Tile[]) {
    if (!tiles.length) { this.next = null; if (shadeUniforms.uShaded.value) { shadeUniforms.uShaded.value = false; this.onchange?.() } return }
    if (this.busy) { this.next = tiles; return }
    this.busy = true
    this.worker.postMessage(tiles)
  }
  dispose() { this.worker.terminate(); this.texture.dispose() }
}
