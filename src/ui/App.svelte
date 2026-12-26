<script lang="ts">
  import { onMount } from 'svelte';
  import { loadLibrary, saveCustomDeck, type Library } from './data';
  import { rememberDeck } from './collection';
  import { unlockAudio } from './preferences';
  import { parseFragment } from './share';
  import { Session, configFor } from './session';
  import Setup, { type Resumable } from './Setup.svelte';
  import type { SharedGame } from './share';

  /** The game in progress, saved as its config and actions so it can be replayed exactly. */
  const CURRENT = 'deck-tester:current-game';

  let lib = $state.raw<Library | null>(null);
  let error = $state('');
  let session = $state.raw<Session | null>(null);
  let replay = $state(false);
  let notice = $state('');
  let resume = $state<Resumable | null>(null);

  function saveCurrent() {
    if (!session || replay) return;
    try {
      if (session.state.status === 'playing') localStorage.setItem(CURRENT, JSON.stringify(session.toShared()));
      else localStorage.removeItem(CURRENT);
    } catch {
      /* storage full or unavailable: the game just isn't resumable */
    }
  }

  /** Offer the saved game, if any, on the home screen. */
  function checkResume(l: Library) {
    resume = null;
    let game: SharedGame;
    try {
      const raw = localStorage.getItem(CURRENT);
      if (!raw) return;
      game = JSON.parse(raw) as SharedGame;
    } catch {
      return;
    }
    const discard = () => {
      localStorage.removeItem(CURRENT);
      resume = null;
    };
    try {
      const s = Session.resume(game, l.cards, l.decks);
      if (s.state.status !== 'playing') return discard();
      const name = (id: string) => l.decks.find((d) => d.id === id)?.name.replace(/^Practice: /, '') ?? id;
      resume = {
        label: `${game.decks.length === 2 ? '1v1 · ' : ''}${name(game.decks[0] as string)} · turn ${s.state.turn}`,
        onContinue: () => {
          session = s;
          replay = false;
          resume = null;
        },
        onDiscard: discard,
      };
    } catch {
      discard(); // decks changed since it was saved
    }
  }

  // Save the game every couple of seconds while it changes, and when the page is hidden.
  $effect(() => {
    if (!session || replay) return;
    let last = -1;
    const tick = () => {
      if (session && session.actions.length !== last) {
        last = session.actions.length;
        saveCurrent();
      }
    };
    const iv = setInterval(tick, 2000);
    const hide = () => saveCurrent();
    addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearInterval(iv);
      removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
    };
  });

  function exitGame() {
    saveCurrent();
    session = null;
    if (lib) checkResume(lib);
  }

  function start(game: SharedGame) {
    try {
      session = new Session(game, configFor(game, (lib as Library).cards, (lib as Library).decks));
      replay = false;
      resume = null;
      rememberDeck(game.decks[0]!);
      saveCurrent();
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function openFragment(l: Library) {
    const frag = await parseFragment(location.hash);
    if (!frag) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (frag.kind === 'deck') {
      saveCustomDeck({ ...frag.deck, id: frag.deck.id.startsWith('custom-') ? frag.deck.id : `custom-${frag.deck.id}` });
      lib = await loadLibrary();
      notice = `Added shared deck "${frag.deck.name}". Pick it from the deck list.`;
    } else {
      // A shared game: make sure its decks exist, then open it as a replay.
      const game = frag.game;
      for (const d of game.custom ?? []) saveCustomDeck(d);
      lib = await loadLibrary();
      try {
        session = Session.resume(game, (lib as Library).cards, (lib as Library).decks);
        replay = true;
      } catch (e) {
        error = `Could not open the shared game: ${(e as Error).message}`;
      }
    }
  }

  onMount(async () => {
    try {
      lib = await loadLibrary();
      checkResume(lib);
      await openFragment(lib);
    } catch (e) {
      error = `Could not load card data: ${(e as Error).message}`;
    }
  });
</script>

<svelte:window onpointerup={unlockAudio} onkeydown={unlockAudio} />

{#if error}
  <div class="msg"><p>{error}</p><button onclick={() => (error = '')}>Dismiss</button></div>
{/if}
{#if !lib}
  <div class="msg"><p class="dim">Loading…</p></div>
{:else if session}
  {#await import('./Game.svelte')}
    <div class="msg">Loading table…</div>
  {:then table}
    {#key session}
      <table.default {session} {replay} lib={lib} onExit={exitGame} onRematch={() => {
        if (session) start({ ...session.game, seed: Math.floor(Math.random() * 2 ** 31), actions: [], mulligan: true });
      }} />
    {/key}
  {:catch}
    <div class="msg">Table unavailable. <button onclick={exitGame}>Back to decks</button></div>
  {/await}
{:else}
  <Setup {lib} {notice} {resume} onStart={start} onLibrary={(l) => (lib = l)} />
{/if}

<style>
  .msg { padding: 24px 16px; text-align: center; }
</style>
