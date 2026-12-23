<script lang="ts">
  import { images } from './images';

  let { id, identity, lazy = false }: {
    id: string | undefined;
    identity: string[];
    lazy?: boolean;
  } = $props();
  let frame: HTMLSpanElement;
  let src = $state<string | null>(null);

  $effect(() => {
    const card = id;
    src = null;
    if (!card) return;
    let live = true;
    const load = () => {
      images.get(card, 'art_crop').then((url) => {
        if (live) src = url;
      });
    };
    // Keep the shared, rate-limited queue free of offscreen decks.
    let observer: IntersectionObserver | undefined;
    if (lazy) {
      observer = new IntersectionObserver(([entry]) => {
        if (live && entry?.isIntersecting) {
          observer?.disconnect();
          load();
        }
      });
      observer.observe(frame);
    } else load();
    return () => {
      live = false;
      observer?.disconnect();
    };
  });
</script>

<span class="art" bind:this={frame} aria-hidden="true"
  style:--left={`var(--${identity[0] ?? 'gold'})`}
  style:--right={`var(--${identity.at(-1) ?? 'gold'})`}>
  {#if src}<img {src} alt="" />{/if}
</span>

<style>
  .art {
    position: absolute; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none;
    background:
      radial-gradient(ellipse at 65% 30%, transparent, #080e1be8),
      linear-gradient(125deg, var(--left), #232339 50%, var(--right));
  }
  .art::before {
    content: ''; position: absolute; inset: 0; opacity: .6;
    background: url('./compass.svg') 75% center / auto 110% no-repeat;
  }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 35%; }
  @media (prefers-reduced-motion: no-preference) {
    img { animation: reveal .32s ease-out; }
    @keyframes reveal { from { opacity: 0; } }
  }
</style>
