// Ambient typing for the runtime-provided "@opencode/plugin" virtual module.
// The real module is supplied by the OpenCode host at runtime; tests use scripts/stub-plugin.mjs.
declare module "@opencode/plugin" {
  export interface PluginDef {
    readonly id: string
    setup(ctx: any): Promise<void | (() => void | Promise<void>)> | void | (() => void | Promise<void>)
  }
  export const Plugin: {
    define<T extends PluginDef>(plugin: T): T
  }
  const _default: { Plugin: typeof Plugin }
  export default _default
}
