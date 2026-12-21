// `tsc` does not read .svelte files (svelte-check does, via tsconfig.svelte.json), so give the imports a type.
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<any>;
  export default component;
}

/** App version from package.json, set by Vite at build time. */
declare const __APP_VERSION__: string;
