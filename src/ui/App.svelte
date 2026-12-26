<script lang="ts">
  import { onMount } from 'svelte';
  import { loadLibrary, saveCustomDeck, type Library } from './data';
  import { rememberDeck } from './collection';
  import { unlockAudio } from './preferences';
  import { parseFragment } from './share';
  import { Session, deckOf } from './session';
  import Setup, { type Resumable } from './Setup.svelte';
  import type { SharedGame } from './share';
  import { FriendLink, type Player, type Wire } from './friend/link';

  /** The game in progress, saved as its config and actions so it can be replayed exactly. */
  const CURRENT = 'deck-tester:current-game';

  let lib = $state.raw<Library | null>(null);
  let error = $state('');
  let session = $state.raw<Session | null>(null);
  let replay = $state(false);
  let notice = $state('');
  let resume = $state<Resumable | null>(null);

  /** Playing a friend: the connection, a number that goes up when it changes, and this player. */
  let link = $state.raw<FriendLink | null>(null);
  let linkTick = $state(0);
  let meNow = $state.raw<Player | null>(null);
  let connecting = $state(false);

  function useLink(seat: 0 | 1, me: Player): FriendLink {
    link?.close();
    const l = new FriendLink(seat, me, __APP_VERSION__);
    l.onchange = () => linkTick++;
    l.onstart = (game) => {
      start(game);
      return session?.game.friend?.id === game.friend?.id ? session : null;
    };
    meNow = me;
    return (link = l);
  }

  function meet(hosting: boolean, deckId: string, name: string) {
    const deck = lib?.decks.find((d) => d.id === deckId);
    if (!deck) return;
    useLink(hosting ? 0 : 1, { name, deck });
    connecting = true;
  }

  function connected(wire: Wire) {
    connecting = false;
    link?.attach(wire);
  }

  function changeDeck(id: string) {
    const deck = lib?.decks.find((d) => d.id === id);
    if (!deck || !meNow) return;
    link?.setMe((meNow = { ...meNow, deck }));
  }

  function leaveFriend() {
    connecting = false;
    link?.close();
    link = null;
    if (lib) checkResume(lib);
  }

  /** Cancelled before any connection: back to where it was started from. */
  function stopConnecting() {
    connecting = false;
    if (!session && !link?.peer) leaveFriend();
  }

  // A phone that locks its screen drops the connection: keep it on while playing a friend.
  $effect(() => {
    if (!link) return;
    let lock: { release: () => Promise<void> } | undefined;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const got = await navigator.wakeLock.request('screen');
        if (over) void got.release();
        else lock = got;
      } catch {
        /* not supported, or battery saver: the player keeps the screen on */
      }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  });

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
      const mine = deckOf(game, s.me, l.decks);
      const friend = game.friend;
      resume = {
        label: `${game.decks.length === 2 ? '1v1 · ' : ''}${mine?.name.replace(/^Practice: /, '') ?? game.decks[0]}${friend ? ` vs ${friend.names[1 - s.me]}` : ''} · turn ${s.state.turn}`,
        onContinue: () => {
          session = s;
          replay = false;
          resume = null;
          if (friend) {
            useLink(friend.seat, { name: friend.names[friend.seat], deck: friend.decks[friend.seat] }).play(s);
            connecting = true;
          }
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
    leaveFriend();
  }

  function rematch() {
    if (!session) return;
    if (link) {
      // With a friend: back to the lobby, where both may change decks.
      session = null;
      link.lobby();
      linkTick++;
    } else start({ ...session.game, seed: Math.floor(Math.random() * 2 ** 31), actions: [], mulligan: true });
  }

  function start(game: SharedGame) {
    try {
      // A friend may hand over a game that is under way, with its actions.
      session = Session.resume(game, (lib as Library).cards, (lib as Library).decks);
      replay = false;
      resume = null;
      rememberDeck(game.decks[session.me]!);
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
      <table.default {session} {replay} lib={lib} onExit={exitGame} onRematch={rematch}
        {link} {linkTick} onReconnect={() => (connecting = true)} />
    {/key}
  {:catch}
    <div class="msg">Table unavailable. <button onclick={exitGame}>Back to decks</button></div>
  {/await}
{:else if link && meNow && (!connecting || link.peer)}
  {#await import('./friend/Lobby.svelte') then lobby}
    <lobby.default {link} tick={linkTick} me={meNow} {lib} onDeck={changeDeck} onReconnect={() => (connecting = true)} onClose={leaveFriend}
      onStart={() => { link?.start(Math.floor(Math.random() * 2 ** 31), crypto.randomUUID()); linkTick++; }} />
  {/await}
{:else}
  <Setup {lib} {notice} {resume} onStart={start} onFriend={meet} onLibrary={(l) => (lib = l)} />
{/if}

{#if connecting && link}
  {#await import('./friend/Connect.svelte') then connect}
    <connect.default hosting={(session ? session.me : link.seat) === 0} again={!!session || !!link.peer} onWire={connected} onClose={stopConnecting} />
  {:catch}
    <div class="msg">Could not open the connection screen. <button onclick={leaveFriend}>Back</button></div>
  {/await}
{/if}

<style>
  .msg { padding: 24px 16px; text-align: center; }
</style>
