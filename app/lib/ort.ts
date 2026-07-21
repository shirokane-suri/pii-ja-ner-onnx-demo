const WASM_PATH = "/ort/ort-wasm-simd-threaded.asyncify.wasm";

type OrtModule = typeof import("onnxruntime-web/webgpu");

let ortPromise: Promise<OrtModule> | null = null;

/** Load ORT only in response to a browser action so Next.js never executes it
 * while prerendering the page on the server. */
export function getOrt() {
  if (!ortPromise) {
    ortPromise = import("onnxruntime-web/webgpu").then((ort) => {
      ort.env.wasm.wasmPaths = { wasm: WASM_PATH };
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      return ort;
    });
  }

  return ortPromise;
}
