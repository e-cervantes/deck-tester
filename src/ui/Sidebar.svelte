<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * A drawer that slides in from the left. Closes on the scrim, the ✕ button,
   * Escape, the browser's back button, or a swipe to the left.
   */
  let { open, onClose, children }: { open: boolean; onClose: () => void; children: Snippet } = $props();

  let startX: number | null = null;
  const down = (e: PointerEvent) => (startX = e.clientX);
  function up(e: PointerEvent) {
    if (startX !== null && startX - e.clientX > 60) onClose();
    startX = null;
  }

  // The back button closes the drawer instead of leaving the app.
  $effect(() => {
    if (!open) return;
    history.pushState({ drawer: true }, '');
    let closedByBack = false;
    const onPop = () => {
      closedByBack = true;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('popstate', onPop);
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('popstate', onPop);
      removeEventListener('keydown', onKey);
      if (!closedByBack && history.state?.drawer) history.back();
    };
  });
</script>

{#if open}
  <div class="scrim" role="presentation" onclick={onClose}></div>
  <nav class="drawer" aria-label="Menu" data-testid="sidebar" onpointerdown={down} onpointerup={up}>
    <div class="head">
      <b>Deck Tester</b>
      <button class="ghost" onclick={onClose} aria-label="Close menu">✕</button>
    </div>
    <div class="body">{@render children()}</div>
  </nav>
{/if}

<style>
  .scrim { position: fixed; inset: 0; background: #0009; z-index: 40; animation: fade 0.15s ease-out; }
  .drawer {
    position: fixed; top: 0; bottom: 0; left: 0; z-index: 41; width: min(300px, 84vw);
    display: flex; flex-direction: column; background: var(--panel); border-right: 1px solid var(--line);
    box-shadow: 8px 0 30px #000a; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom) env(safe-area-inset-left);
    animation: slide 0.18s ease-out; touch-action: pan-y;
  }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 10px 8px 6px 16px; font-size: 17px; }
  .body { overflow-y: auto; padding: 4px 10px 16px; display: flex; flex-direction: column; gap: 4px; }
  @keyframes slide { from { transform: translateX(-100%); } }
  @keyframes fade { from { opacity: 0; } }
</style>
