const SRC = new URL("../src/", import.meta.url);
const TRIES = ["", ".ts", ".tsx", ".js", "/index.ts"];

export async function resolve(specifier, context, next) {
  const target = specifier.startsWith("@/") ? new URL(specifier.slice(2), SRC).href : specifier;
  for (const ending of TRIES) {
    try {
      return await next(target + ending, context);
    } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") throw e;
    }
  }
  return next(target, context);
}
