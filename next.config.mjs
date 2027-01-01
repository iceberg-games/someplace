/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "pg",
    "@tensorflow/tfjs",
    "@tensorflow/tfjs-backend-wasm",
    "nsfwjs",
    "jpeg-js",
    "onnxruntime-node",
    "sharp",
    "pngjs",
  ],
};

export default nextConfig;
