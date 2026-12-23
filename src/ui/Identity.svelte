<script lang="ts">
  import { COLORS } from '../engine';
  let { identity }: { identity: string[] } = $props();
</script>

<span class="colors">
  {#each COLORS.filter((color) => identity.includes(color)) as color}
    <span style:background={`var(--${color})`}>{color}</span>
  {:else}—{/each}
</span>

<style>
  .colors { display: inline-flex; gap: 2px; }
  .colors span {
    display: grid; place-items: center; width: 17px; height: 17px; border-radius: 50%;
    color: #090c14; font: bold 11px Georgia, serif; box-shadow: inset 0 1px 2px #fff7;
  }
</style>
