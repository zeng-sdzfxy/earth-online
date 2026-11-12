import { build, createServer } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Dedicated frontend only: no import of the formal server, store or credentials.
const root = resolve("src/system-lab");
const config = {
  configFile: false as const,
  root,
  publicDir: false as const,
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 3192,
    strictPort: true,
    fs: { allow: [root, resolve("node_modules"), resolve("src/ui")] },
  },
  build: {
    outDir: resolve("artifacts/system-lab/build"),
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
