<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, onClose, children }: { title: string; onClose: () => void; children: Snippet } = $props();
</script>

<div class="scrim" role="presentation" onclick={onClose}></div>
<div class="sheet" role="dialog" aria-label={title}>
  <div class="head row">
    <h3 class="grow ellipsis">{title}</h3>
    <button class="ghost" onclick={onClose} aria-label="Close">✕</button>
  </div>
  <div class="body">{@render children()}</div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: #0009; z-index: 20; }
  .sheet { position: fixed; left: 50%; transform: translateX(-50%); bottom: 0; width: min(100%, 560px); max-height: 82%; z-index: 21; background: var(--panel); border-top: 1px solid var(--line); border-radius: 16px 16px 0 0; display: flex; flex-direction: column; padding-bottom: env(safe-area-inset-bottom); }
  @media (orientation: landscape) and (max-height: 520px) {
    .sheet { left: auto; right: 0; top: 0; bottom: 0; transform: none; width: min(440px, 58vw); max-height: none; border-radius: 16px 0 0 16px; border-top: 0; border-left: 1px solid var(--line); box-shadow: -8px 0 30px #000a; }
  }
  .head { padding: 6px 8px 0 14px; }
  .body { overflow-y: auto; padding: 8px 14px 14px; display: flex; flex-direction: column; gap: 8px; }
</style>
