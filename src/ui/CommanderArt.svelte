<script lang="ts">
  import { images } from './images';

  let { id, identity, lazy = false, heraldry = false }: {
    id: string | undefined;
    identity: string[];
    lazy?: boolean;
    heraldry?: boolean;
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
  {#if src}
    <img {src} alt="" />
  {:else if heraldry}
    <!-- A two-tone winged helm when the player has no artwork cached. -->
    <svg viewBox="0 0 64 64" fill="#ffe8ac" aria-hidden="true">
      <path fill="#0b121d" d="M6 62 9 48 22 42 14 22 32 5 50 22 42 42 55 48 58 62Z"/>
      <path d="M7 13 21 24 19 31 10 25ZM57 13 43 24 45 31 54 25ZM13 30 19 34 21 41Z M51 30 45 34 43 41Z"/>
      <path d="M32 6 18 19 18 26 32 31 46 26 46 19Z"/>
      <path fill="#a07040" d="M32 6 46 19 46 26 32 31Z"/>
      <path fill="#101723" d="M21 22 32 25 43 22 32 29Z"/>
      <path d="M20 31 28 36 30 50 23 44ZM44 31 36 36 34 50 41 44Z"/>
      <path fill="var(--left)" d="M32 10 35 19 32 23 29 19Z M9 51 19 45 28 56ZM55 51 45 45 36 56Z"/>
    </svg>
  {/if}
</span>

<style>
  .art {
    position: absolute; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none;
    background:
      radial-gradient(ellipse at 65% 30%, transparent, #080e1be8),
      linear-gradient(125deg, var(--left), #232339 50%, var(--right));
  }
  svg { position: absolute; width: 96%; inset: 0 2%; }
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
