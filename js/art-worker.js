// Tapiz's abstract and gradient designs, rendered off the main thread on an OffscreenCanvas.
// Tapiz's scripts run here in their own global scope, so their names never clash with Silueta's.
// Messages: { id, N, st } → { id, bmp } | { id, error }.
self.document = { createElement: () => new OffscreenCanvas(1, 1) }; // the one DOM call in art.js
importScripts("tapiz/data.js?v=7", "tapiz/noise.js?v=7", "tapiz/render.js?v=7", "tapiz/art.js?v=7");

self.onmessage = ({ data }) => {
  const { id, N, st } = data;
  try {
    const c = new OffscreenCanvas(N, N);
    render(c, st, { W: N, H: N, k: 1 });
    const bmp = c.transferToImageBitmap();
    self.postMessage({ id, bmp }, [bmp]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
