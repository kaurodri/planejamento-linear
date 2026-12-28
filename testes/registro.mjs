// Ensina o Node a resolver os imports do projeto: "@/x" e caminhos sem extensão.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const src = path.join(import.meta.dirname, "..", "src");

registerHooks({
  resolve(alvo, contexto, seguir) {
    const base = alvo.startsWith("@/")
      ? path.join(src, alvo.slice(2))
      : alvo.startsWith(".") && contexto.parentURL?.startsWith("file:")
        ? path.resolve(path.dirname(fileURLToPath(contexto.parentURL)), alvo)
        : null;
    if (base && !path.extname(base) && existsSync(`${base}.ts`))
      return seguir(pathToFileURL(`${base}.ts`).href, contexto);
    return seguir(alvo, contexto);
  },
});
