// Background removal off the main thread (module worker). Messages: {blob, model} → {progress} … {out} | {error}.
import { removeBackground } from "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";

self.onmessage = async (e) => {
  const { blob, model } = e.data;
  try {
    const out = await removeBackground(blob, {
      model, output: { format: "image/png", type: "foreground" },
      progress: (key, cur, total) => self.postMessage({ progress: [key, cur, total] }),
    });
    self.postMessage({ out });
  } catch (err) {
    self.postMessage({ error: String((err && err.message) || err) });
  }
};
