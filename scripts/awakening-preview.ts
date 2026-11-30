import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { build, createServer } from "vite";

// This entry serves synthetic data only and never imports the formal server.
const root = resolve("src/awakening-preview");
const config = {
  configFile: false as const,
  root,
  publicDir: false as const,
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 3197,
    strictPort: true,
    fs: { allow: [root, resolve("node_modules"), resolve("src/system")] },
  },
  build: {
    outDir: resolve("artifacts/p012/build"),
    emptyOutDir: false,
  },
};

if (process.argv.includes("--build")) {
  await build(config);
} else {
  const server = await createServer(config);
  await server.listen();
  server.printUrls();
}
