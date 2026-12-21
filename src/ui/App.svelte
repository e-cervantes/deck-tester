<script lang="ts">
  import { onMount } from 'svelte';
  import { loadLibrary, saveCustomDeck, type Library } from './data';
  import Game from './Game.svelte';
  import { parseFragment } from './share';
  import { Session, configFor } from './session';
  import Setup from './Setup.svelte';
  import type { SharedGame } from './share';

  let lib = $state.raw<Library | null>(null);
  let error = $state('');
  let session = $state.raw<Session | null>(null);
  let replay = $state(false);
  let notice = $state('');

  function start(game: SharedGame) {
    try {
      session = new Session(game, configFor(game, (lib as Library).cards, (lib as Library).decks));
      replay = false;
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
      await openFragment(lib);
    } catch (e) {
      error = `Could not load card data: ${(e as Error).message}`;
    }
  });
</script>

{#if error}
  <div class="msg"><p>{error}</p><button onclick={() => (error = '')}>Dismiss</button></div>
{/if}
{#if !lib}
  <div class="msg"><p class="dim">Loading…</p></div>
{:else if session}
  <Game {session} {replay} lib={lib} onExit={() => (session = null)} />
{:else}
  <Setup {lib} {notice} onStart={start} onLibrary={(l) => (lib = l)} />
{/if}

<style>
  .msg { padding: 24px 16px; text-align: center; }
</style>
