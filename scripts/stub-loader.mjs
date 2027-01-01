// Node module-resolution hook: maps "@opencode/plugin" to the local test stub.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@opencode/plugin") {
    return {
      url: new URL("./stub-plugin.mjs", import.meta.url).href,
      shortCircuit: true,
    }
  }
  return nextResolve(specifier, context)
}
