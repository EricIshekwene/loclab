// The distance volume around the head, on its way to the contact solver.

// Predict each value from its left, front and lower neighbours in the slice
// and keep only the difference.
export function pack(values, [width, depth]) {
  const out = new Uint8Array(values.length), slice = width * depth
  for (let i = 0; i < values.length; i++) {
    const x = i % width, y = i % slice >= width
    out[i] = values[i] - (x ? values[i - 1] : 0) - (y ? values[i - width] : 0) + (x && y ? values[i - width - 1] : 0)
  }
  return out
}
export function unpack(bytes, [width, depth]) {
  const out = new Int8Array(bytes.length), slice = width * depth
  for (let i = 0; i < bytes.length; i++) {
    const x = i % width, y = i % slice >= width
    out[i] = bytes[i] + (x ? out[i - 1] : 0) + (y ? out[i - width] : 0) - (x && y ? out[i - width - 1] : 0)
  }
  return out
}

// Read `scalp.bin`: a length, the shape as JSON, then the compressed values.
export async function readVolume(buffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const shape = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  if (!globalThis.DecompressionStream) throw Error('This browser is too old for LocLab. Please update it.')
  const stream = new Blob([new Uint8Array(buffer, 4 + length)]).stream().pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  if (bytes.length !== shape.size[0] * shape.size[1] * shape.size[2]) throw Error('The head data did not load completely.')
  return {...shape, d: unpack(bytes, shape.size)}
}
