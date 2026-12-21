// `tsc` does not read .svelte files (svelte-check does, via tsconfig.svelte.json), so give the imports a type.
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<any>;
  export default component;
}
