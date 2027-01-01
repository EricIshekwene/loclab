// Hair that lies close over the scalp keeps light away from it. Every loc
// brings a small map of its own share. This adds them up, softens the result
// and hands it to the skin. The sums run in a worker.
import * as THREE from 'three'
import {shadeSize} from '../../lab/section.js'
import {Hired} from '@/sim/hire'
import type {Section} from './section'
import {shadeUniforms} from './skin'
import ShadeWorker from './scalp-shade.worker?worker'

type Tile = NonNullable<Section['shade']>

export class ScalpShade {
  private readonly texture = new THREE.DataTexture(new Uint8Array(shadeSize * shadeSize), shadeSize, shadeSize, THREE.RedFormat)
  private readonly helper: Hired
  // What is being worked on.
  private tiles: Tile[] | null = null
  onchange: (() => void) | null = null

  constructor() {
    const t = this.texture
    t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
    t.unpackAlignment = 1
    shadeUniforms.uShade.value = t
    this.helper = new Hired({
      make: () => new ShadeWorker({name: 'scalp shade'}),
      brief: worker => {
        worker.onmessage = ({data}: MessageEvent<Uint8Array>) => {
          this.tiles = null
          t.image.data = data as Uint8Array<ArrayBuffer>
          t.needsUpdate = true
          shadeUniforms.uShaded.value = true
          this.onchange?.()
        }
        if (this.tiles) worker.postMessage(this.tiles)
      },
      // Then the scalp stays without this shade.
      gone: () => { this.tiles = null; this.onchange?.() },
    })
  }
  get settled() { return !this.tiles }
  // An empty list turns the shading off, as for old cases without real roots. A new
  // one may come only when the last one is done, see turns.ts.
  set(tiles: Tile[]) {
    if (!tiles.length) { if (shadeUniforms.uShaded.value) { shadeUniforms.uShaded.value = false; this.onchange?.() } return }
    if (this.helper.over) return
    this.tiles = tiles
    this.helper.worker.postMessage(tiles)
  }
  dispose() { this.helper.end(); this.texture.dispose() }
}
