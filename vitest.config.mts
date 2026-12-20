import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// On Windows the same folder can be reached as "e:\..." or "E:\..." depending on
// the shell. Node treats those as different modules, which loads Vitest twice
// (missing matchers, "failed to find the runner"). Normalise the drive letter.
const root = path.resolve(import.meta.dirname).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const at = (p: string) => path.join(root, p);

const alias = {
  "@": at("src"),
  // `server-only` throws outside the React Server environment; tests run server code directly.
  "server-only": at("tests/stubs/server-only.ts"),
};

export default defineConfig({
  root,
  plugins: [react()],
  resolve: { alias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          root,
          environment: "jsdom",
          globals: true,
          setupFiles: [at("tests/setup.ts")],
          include: ["tests/unit/**/*.test.{ts,tsx}"],
          css: false,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          root,
          environment: "node",
          globals: true,
          include: ["tests/integration/**/*.test.ts"],
          setupFiles: [at("tests/integration/setup.ts")],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
