// @ts-check
import { defineConfig } from "astro/config";

// Página estática: el build queda en ./dist y lo sirve el Worker deskathon-web (Static Assets).
export default defineConfig({
  output: "static",
  site: "https://deskathon-web.workers.dev",
  build: { inlineStylesheets: "auto" },
});
