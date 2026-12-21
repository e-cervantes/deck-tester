import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
  preprocess: vitePreprocess(),
  compilerOptions: {
    // `class:` directives are still the clearest way to toggle state classes here.
    warningFilter: (w) => w.code !== 'class_directive_deprecated',
  },
};
