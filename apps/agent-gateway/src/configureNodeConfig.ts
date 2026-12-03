import path from "node:path";
import { fileURLToPath } from "node:url";

/** Must run before `import config from "config"` (per-app `config/` folder, like ai-agent-gateway). */
const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
if (!process.env.NODE_CONFIG_DIR) {
  process.env.NODE_CONFIG_DIR = path.join(appRoot, "config");
}