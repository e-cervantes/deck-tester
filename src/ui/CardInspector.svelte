<script lang="ts">
  import type { CardDef } from '../engine';
  import { costText, rulesSummary } from './describe';
  import { images } from './images';

  let { card, showImages }: { card: CardDef | undefined; showImages: boolean } = $props();
  let src = $state<string | null>(null);

  $effect(() => {
    src = null;
    const id = card?.scryfallId;
    if (!id || !showImages) return;
    let live = true;
    // Download images saves the small printing. Keep it as an offline fallback.
    const timer = setTimeout(async () => {
      const small = await images.get(id, 'small');
      if (!live) return;
      src = small;
      const normal = await images.get(id, 'normal', { network: navigator.onLine });
      if (live && normal) src = normal;
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  });
</script>

<aside aria-label="Card preview" data-testid="inspector">
  <header class="display">Deck Tester</header>
  <div class="label">Card preview</div>
  {#if card}
    {#key card}
      <div class="scroll">
        <div class="print">
          {#if src}
            <img {src} alt={card.name} />
          {:else}
            <strong class="display">{card.name}</strong>
          {/if}
        </div>
        <h2>{card.name}</h2>
        <div class="type">{card.typeLine ?? card.type}</div>
        <div class="tags">
          {#if card.type !== 'land' && card.id !== 'face-down'}<span class="chip">Cost {costText(card.cost)}</span>{/if}
          {#if card.type === 'creature'}<span class="chip">{card.power} / {card.toughness}</span>{/if}
        </div>
        {#if card.flagged}<p class="warning">⚠ {card.flagged}</p>{/if}
        {#if card.text}<p>{card.text}</p>
        {:else}{#each rulesSummary(card) as line}<p>{line}</p>{/each}{/if}
      </div>
    {/key}
  {/if}
  <div class="hint small dim">Hover or focus a card to inspect it.</div>
</aside>

<style>
  aside { min-height: 0; min-width: 0; grid-area: inspect; display: flex; flex-direction: column; background: #0c1019f5; border-right: 1px solid var(--line); }
  header { color: #ffe0a3; font-size: clamp(18px, 1.55vw, 26px); padding: 17px; border-bottom: 1px solid var(--line); }
  .label { text-transform: uppercase; letter-spacing: .16em; font-weight: 700; font-size: 11px; color: var(--dim); padding: 16px 16px 10px; }
  .scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 16px; overflow-wrap: anywhere; scrollbar-width: thin; }
  .print {
    display: grid; place-items: end center; aspect-ratio: 5/7; overflow: hidden; border-radius: 12px;
    background: url('./compass.svg') center 35% / 80% auto no-repeat, radial-gradient(ellipse at top, #453952, #121827);
    border: 1px solid #d7b77859; color: #ffe0a3;
  }
  img { width: 100%; height: 100%; object-fit: cover; }
  strong { padding: 14px; text-align: center; text-shadow: 0 2px 4px black; }
  h2 { margin: 16px 0 6px; font-size: 18px; line-height: 1.2; }
  .type { color: var(--gold); font-size: 13px; }
  .tags { display: flex; gap: 6px; margin-top: 10px; }
  p { line-height: 1.55; font-size: 13px; white-space: pre-line; color: #d6dbe8; }
  .warning { color: var(--warn); }
  .hint { border-top: 1px solid var(--line); padding: 14px 16px; }
</style>
