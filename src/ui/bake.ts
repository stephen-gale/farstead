// Textures drawn on a canvas, kept as plain pixel data. Android Chrome can wipe a canvas's pixels while the app is in
// the background (to save memory), and a texture made straight from the canvas would come back blank: the cave and
// forest floors turned black after minimising. Copying the pixels into memory first keeps them whatever happens.
import * as THREE from 'three';

export function baked(c: HTMLCanvasElement): THREE.DataTexture {
  const { width: w, height: h } = c, src = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  // Canvases are top row first; textures (with no flip for raw data) are bottom row first.
  const data = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) data.set(src.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
