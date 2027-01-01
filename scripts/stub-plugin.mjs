// Minimal stand-in for "@opencode/plugin" so plugins can be loaded in plain Node for tests.
export const Plugin = {
  define: (plugin) => plugin,
}

export default { Plugin }
