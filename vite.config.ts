import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so the build works on GitHub Pages (/peitho/) and on a root domain alike.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
