import * as THREE from 'three/webgpu';

// Headless verification support. Presenting a WebGPU canvas is not possible in some headless
// sandboxes, so with ?shot frames are rendered into an offscreen target that can be read back.
export function createShotTarget(renderer) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.RenderTarget(size.x, size.y, { type: THREE.UnsignedByteType, depthBuffer: false });
  window.__capture = async () => {
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, size.x, size.y);
    const c = document.createElement('canvas');
    c.width = size.x; c.height = size.y;
    const g = c.getContext('2d');
    const img = g.createImageData(size.x, size.y);
    const flip = !renderer.backend.isWebGPUBackend;
    for (let y = 0; y < size.y; y++) {
      const src = (flip ? size.y - 1 - y : y) * size.x * 4;
      img.data.set(px.subarray(src, src + size.x * 4), y * size.x * 4);
    }
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  };
  return rt;
}
