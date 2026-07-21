import { copyFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const filename = "ort-wasm-simd-threaded.asyncify.wasm";
const source = resolve(root, "node_modules", "onnxruntime-web", "dist", filename);
const destinationDirectory = resolve(root, "public", "ort");
const destination = resolve(destinationDirectory, filename);

await mkdir(destinationDirectory, { recursive: true });
await copyFile(source, destination);
console.log(`Copied ONNX Runtime WebAssembly binary to public/ort/${filename}`);
