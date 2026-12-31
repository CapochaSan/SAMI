import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const portadasDir = resolve(__dirname, "..", "public", "images", "portadas-inicio");
const manifestPath = join(portadasDir, "manifest.json");
const EXTENSIONES_VALIDAS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

mkdirSync(portadasDir, { recursive: true });

let archivos = [];
try {
  archivos = readdirSync(portadasDir)
    .filter((nombre) => {
      if (nombre === ".gitkeep" || nombre === "manifest.json") return false;
      const ext = extname(nombre).toLowerCase();
      return EXTENSIONES_VALIDAS.has(ext);
    })
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
} catch {
  archivos = [];
}

const items = archivos.map((filename, index) => ({
  id: `portada-${String(index + 1).padStart(2, "0")}`,
  src: `/images/portadas-inicio/${encodeURIComponent(filename)}`,
  filename
}));

const manifest = {
  generatedAt: new Date().toISOString(),
  count: items.length,
  items
};

writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(
  `[sync-portadas-manifest] ${items.length} portadas registradas en manifest.json`
);
