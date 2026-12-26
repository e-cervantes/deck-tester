<script lang="ts">
  import { deckCoverage, FOCUS_DECK_IDS, isLocked, type DeckEntry } from '../data/library';
  import CommanderArt from './CommanderArt.svelte';
  import Identity from './Identity.svelte';
  import type { Library } from './data';
  import { loadLibrary } from './data';
  import TableSettings from './TableSettings.svelte';
  import DeckPicker from './DeckPicker.svelte';
  import { images } from './images';
  import { encodeDeck, linkFor, type SharedGame } from './share';
  import Sidebar from './Sidebar.svelte';
  import { updatePrecons } from './update';

  /** A saved game that can be picked up again. */
  export interface Resumable {
    label: string;
    onContinue: () => void;
    onDiscard: () => void;
  }

  interface Props {
    lib: Library;
    notice?: string;
    resume?: Resumable | null;
    onStart: (g: SharedGame) => void;
    /** Play a friend: host or join, with this deck and name. */
    onFriend: (hosting: boolean, deckId: string, name: string) => void;
    onLibrary: (l: Library) => void;
  }
  let { lib, notice = '', resume = null, onStart, onFriend, onLibrary }: Props = $props();

  const SAVED = 'deck-tester:setup';
  const SPEED = 'deck-tester:speed';
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED) ?? '{}') as { slots?: string[]; level?: 1 | 2 | 3; players?: 2 | 4; versus?: 'bot' | 'friend' };
    } catch {
      return {};
    }
  })();

  const decks = () => lib.decks;
  const locked = (d: DeckEntry) => isLocked(d, decks(), lib.cards);
  const open = (id: string) => {
    const d = decks().find((x) => x.id === id);
    return !!d && !locked(d);
  };
  const deckById = (id: string) => decks().find((d) => d.id === id);
  function defaultSlots(): string[] {
    const focus = FOCUS_DECK_IDS.filter((id) => decks().some((d) => d.id === id));
    const pool = [...focus, ...decks().map((d) => d.id)];
    return pool.slice(0, 4);
  }
  let slots = $state<string[]>(saved.slots?.length === 4 && saved.slots.every(open) ? saved.slots : defaultSlots());
  let level = $state<1 | 2 | 3>(saved.level ?? 2);
  let players = $state<2 | 4>(saved.players === 2 ? 2 : 4);
  let versus = $state<'bot' | 'friend'>(saved.versus === 'friend' ? 'friend' : 'bot');
  const friendly = $derived(players === 2 && versus === 'friend');
  let name = $state(localStorage.getItem('deck-tester:name') ?? '');
  /** The decks that play. The other bots keep theirs for the next game with four players. */
  const seats = $derived(slots.slice(0, friendly ? 1 : players));
  let speed = $state<string>(localStorage.getItem(SPEED) || 'normal');
  /** Seat whose deck is being picked, or null when the picker is closed. */
  let picking = $state<number | null>(null);
  let menu = $state(false);
  let about = $state(false);
  let status = $state('');
  let busy = $state(false);

  const shortName = (d: DeckEntry | undefined) => d?.name.replace(/^Practice: /, '') ?? 'Pick a deck';
  const mine = $derived(deckById(slots[0] as string));
  const mineCov = $derived(mine ? deckCoverage(mine, lib.cards) : null);

  const portrait = (d: DeckEntry | undefined) => lib.cards[d?.commanders[0] ?? '']?.scryfallId;

  function persist() {
    localStorage.setItem(SAVED, JSON.stringify({ slots, level, players, versus }));
  }

  function pick(id: string) {
    if (picking === null) return;
    slots[picking] = id;
    picking = null;
    persist();
  }

  /** Random opponents: only precons whose every card is implemented. */
  function shuffle() {
    const pool = decks().filter((d) => d.id !== slots[0] && !locked(d) && d.kind === 'precon' && deckCoverage(d, lib.cards).fully);
    if (pool.length === 0) return;
    for (let i = 1; i < players; i++) slots[i] = pool[Math.floor(Math.random() * pool.length)]!.id;
    persist();
  }

  function start() {
    if (!seats.every(open)) return;
    persist();
    const custom = seats.map(deckById).filter((d): d is DeckEntry => !!d && d.id.startsWith('custom-'));
    onStart({ v: 1, seed: Math.floor(Math.random() * 2 ** 31), decks: [...seats], level, actions: [], custom, mulligan: true });
  }

  function meet(hosting: boolean) {
    if (!open(slots[0] as string)) return;
    persist();
    const called = name.trim().slice(0, 16);
    localStorage.setItem('deck-tester:name', called);
    onFriend(hosting, slots[0] as string, called || (hosting ? 'Host' : 'Guest'));
  }

  function setSpeed(s: string) {
    speed = s;
    localStorage.setItem(SPEED, s);
  }

  async function update() {
    busy = true;
    status = 'Checking MTGJSON…';
    try {
      const { added } = await updatePrecons(lib, (d, t) => (status = t ? `Downloading precons ${d}/${t}…` : 'Up to date'));
      onLibrary(await loadLibrary());
      status = added.length ? `Added ${added.length} new precon${added.length > 1 ? 's' : ''}.` : 'Precon list is up to date.';
    } catch {
      status = 'Could not reach MTGJSON. You can keep using the saved decks offline.';
    }
    busy = false;
  }

  async function downloadImages() {
    busy = true;
    const ids = new Set<string>();
    const portraits = new Set<string>();
    for (const id of seats) {
      const d = deckById(id);
      if (!d) continue;
      const art = portrait(d);
      if (art) portraits.add(art);
      for (const n of [...d.commanders, ...d.cards.map((c) => c[0])]) {
        const sid = lib.cards[n]?.scryfallId;
        if (sid) ids.add(sid);
      }
    }
    const all = [
      ...Array.from(portraits, (id) => [id, 'art_crop'] as const),
      ...Array.from(ids, (id) => [id, 'small'] as const),
    ];
    let done = 0;
    let failed = 0;
    for (const [id, version] of all) {
      const url = await images.get(id, version);
      if (!url) failed++;
      status = `Downloading card images ${++done}/${all.length}…`;
    }
    status = failed ? `Done, ${failed} image(s) unavailable (offline or not found).` : `All ${all.length} card images saved for offline use.`;
    busy = false;
  }

  async function share(title: string, url: string, copied: string) {
    if (navigator.share) await navigator.share({ title, url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url);
      status = copied;
    }
  }
  const shareApp = () => share('Deck Tester', location.href.split('#')[0] as string, 'Link copied.');
  async function shareDeck() {
    const d = deckById(slots[0] as string);
    if (d) await share(d.name, linkFor(await encodeDeck(d)), 'Deck link copied.');
  }

  // Swipe in from the left edge opens the menu.
  let edgeX: number | null = null;
  const edgeDown = (e: PointerEvent) => (edgeX = e.clientX < 24 ? e.clientX : null);
  function edgeUp(e: PointerEvent) {
    if (edgeX !== null && e.clientX - edgeX > 60) menu = true;
    edgeX = null;
  }
</script>

<main style:--accent={`var(--${mine?.identity[0] ?? 'gold'})`} onpointerdown={edgeDown} onpointerup={edgeUp}>
  <header class="top">
    <button class="ghost icon" onclick={() => (menu = true)} aria-label="Open menu" data-testid="menu-button">☰</button>
    <div class="grow">
      <h1 class="display">Deck Tester</h1>
      <p class="dim small">{friendly ? 'Commander 1v1 vs a friend' : players === 2 ? 'Commander 1v1 vs 1 bot' : 'Commander pod vs 3 bots'}. Works offline.</p>
    </div>
  </header>
  {#if notice}<p class="chip good">{notice}</p>{/if}
  {#if status && !menu}<p class="small status" role="status">{status}</p>{/if}

  {#if resume}
    <section class="card resume">
      <div class="grow">
        <div class="label">Game in progress</div>
        <b class="ellipsis" style="display:block">{resume.label}</b>
      </div>
      <button class="ghost small" onclick={resume.onDiscard} aria-label="Discard saved game">✕</button>
      <button class="primary" onclick={resume.onContinue}>Continue</button>
    </section>
  {/if}

  <div class="row seg mode" role="radiogroup" aria-label="Players">
    <button class="grow" class:primary={players === 4} role="radio" aria-checked={players === 4} onclick={() => ((players = 4), persist())}>4 players</button>
    <button class="grow" class:primary={players === 2} role="radio" aria-checked={players === 2} onclick={() => ((players = 2), persist())}>1v1</button>
  </div>
  {#if players === 2}
    <div class="row seg mode" role="radiogroup" aria-label="Play against">
      <button class="grow" class:primary={versus === 'bot'} role="radio" aria-checked={versus === 'bot'} onclick={() => ((versus = 'bot'), persist())}>Bot</button>
      <button class="grow" class:primary={versus === 'friend'} role="radio" aria-checked={versus === 'friend'} onclick={() => ((versus = 'friend'), persist())}>Friend</button>
    </div>
  {/if}

  <button class="card mydeck" onclick={() => (picking = 0)} data-testid="my-deck" aria-label={`Your deck: ${shortName(mine)}. Tap to change.`}>
    <CommanderArt id={portrait(mine)} identity={mine?.identity ?? []} />
    <span class="grow info">
      <span class="label">Your deck</span>
      <b class="name display">{shortName(mine)}</b>
      <span class="small ellipsis">{mine?.commanders[0] ?? ''}</span>
      <span class="row chips">
        <Identity identity={mine?.identity ?? []} />
        {#if mineCov}{#if mineCov.fully}<span class="chip good">✓ supported</span>{:else}<span class="chip warn">{Math.round((100 * mineCov.supported) / mineCov.total)}%</span>{/if}{/if}
      </span>
      <span class="change">Change ›</span>
    </span>
  </button>

  {#if friendly}
    <section class="card friend" aria-label="Friend" data-testid="friend-setup">
      <label class="row">Your name <input class="grow" maxlength="16" bind:value={name} placeholder="Shown to your friend" autocomplete="off" /></label>
      <div class="row">
        <button class="primary gilded display grow" disabled={!open(slots[0] as string)} onclick={() => meet(true)}>Host</button>
        <button class="primary gilded display grow" disabled={!open(slots[0] as string)} onclick={() => meet(false)}>Join</button>
      </div>
      <p class="small dim">Sit together on the same Wi-Fi, or join one phone's hotspot. One of you taps Host and the other Join, and you scan each other's code. No internet needed. Each phone holds the whole game, so play with people you trust.</p>
    </section>
  {:else}
  <section class="card opps" aria-label={players === 2 ? 'Opponent' : 'Opponents'}>
    <div class="row">
      <span class="label grow">{players === 2 ? 'Opponent' : 'Opponents'}</span>
      <button class="ghost small" onclick={shuffle} aria-label={players === 2 ? 'Random opponent' : 'Random opponents'}>⤨ Shuffle</button>
    </div>
    <div class="pod" style:--opps={players - 1}>
      {#each seats.slice(1).map(deckById) as deck, index}
        <button class="opp" onclick={() => (picking = index + 1)} aria-label={`Bot ${index + 1}: ${shortName(deck)}. Tap to change.`}>
          <CommanderArt id={portrait(deck)} identity={deck?.identity ?? []} />
          <span class="seatno">Bot {index + 1}</span>
          <span class="caption">
            <Identity identity={deck?.identity ?? []} />
            <span class="oppname">{shortName(deck)}</span>
          </span>
        </button>
      {/each}
    </div>
    <div class="row seg" role="radiogroup" aria-label="Bot level">
      <button class="grow" class:primary={level === 1} role="radio" aria-checked={level === 1} onclick={() => ((level = 1), persist())}>Normal bot{players === 2 ? '' : 's'}</button>
      <button class="grow" class:primary={level === 2} role="radio" aria-checked={level === 2} onclick={() => ((level = 2), persist())}>Smart bot{players === 2 ? '' : 's'}</button>
      <button class="grow" class:primary={level === 3} role="radio" aria-checked={level === 3} onclick={() => ((level = 3), persist())}>Expert bot{players === 2 ? '' : 's'}</button>
    </div>
  </section>
  {/if}

  <footer class="small dim">
    <span data-testid="version">v{__APP_VERSION__}</span> · Unofficial Fan Content · not endorsed by Wizards · <button class="linkish" onclick={() => ((menu = true), (about = true))}>About</button>
  </footer>

  {#if !friendly}<div class="startbar">
    <button class="primary gilded display startbtn" onclick={start} disabled={seats.some((id) => !open(id))}>Start game</button>
  </div>{/if}
</main>

{#if picking !== null}
  <DeckPicker {lib} title={picking === 0 ? 'Your deck' : `Bot ${picking}'s deck`} selected={slots[picking] as string} onPick={pick} onClose={() => (picking = null)} />
{/if}

<Sidebar open={menu} onClose={() => ((menu = false), (about = false))}>
  {#if resume}
    <div class="sect">Game</div>
    <button class="item" onclick={() => ((menu = false), resume?.onContinue())}>▶ Continue game</button>
  {/if}
  <div class="sect">Decks</div>
  <button class="item" disabled={busy} onclick={update}>⟳ Update precons</button>
  <button class="item" onclick={shareDeck}>↗ Share my deck</button>
  <div class="sect">Settings</div>
  <TableSettings />
  <button class="item" disabled={busy} onclick={downloadImages}>⬇ Download card images</button>
  <div class="small dim sub">Saves the images of {friendly ? 'your deck' : players === 2 ? 'both chosen decks' : 'all four chosen decks'} for offline play.</div>
  <div class="sub">
    <div class="small dim">Game speed</div>
    <div class="row seg">
      {#each ['normal', 'fast', 'instant'] as sp}
        <button class="grow" class:primary={speed === sp} onclick={() => setSpeed(sp)}>{sp}</button>
      {/each}
    </div>
  </div>
  <div class="sect">About</div>
  <button class="item" onclick={shareApp}>↗ Share app</button>
  <button class="item" onclick={() => (about = !about)} aria-expanded={about}>ⓘ About and licences</button>
  {#if about}
    <div class="small dim aboutbox" data-testid="about">
      Deck Tester is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
      Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Free and
      non-commercial. Images load from Scryfall on your device and are never bundled. Card data:
      MTGJSON{lib.meta ? ` (built ${lib.meta.built})` : ''}. Software under the MIT license.
    </div>
  {/if}
  {#if status}<p class="small" role="status">{status}</p>{/if}
</Sidebar>

<style>
  main { position: relative; display: flex; flex-direction: column; gap: 12px; min-height: 100%; box-sizing: border-box; max-width: 560px; margin: 0 auto; padding: 8px max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left)); }
  .top { display: flex; align-items: center; gap: 6px; }
  .icon { font-size: 20px; min-width: 44px; padding: 0; }
  h1 { font-size: 22px; margin: 0; }
  .top p { margin: 1px 0 0; }
  .status { margin: 0; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; }
  .label { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--dim); }
  .resume { display: flex; align-items: center; gap: 8px; border-color: var(--gold); }
  main { background: radial-gradient(ellipse 90% 50% at 50% 20%, color-mix(in srgb, var(--accent) 20%, transparent), transparent); }
  h1 { color: #ffe0a3; }
  .mydeck, .opp { position: relative; overflow: hidden; padding: 0; text-align: left; box-shadow: 0 8px 24px #0005; }
  .mydeck { width: 100%; border-color: #e8c36a91; }
  .info, .caption { position: relative; display: flex; flex-direction: column; justify-content: end; }
  .info {
    min-height: clamp(175px, 30svh, 255px); padding: 48px 16px 16px; gap: 4px; text-shadow: 0 1px 4px #000;
    background: linear-gradient(8deg, #080b13 5%, #080b13cc 42%, transparent 80%);
  }
  .info .label { color: var(--gold); letter-spacing: .15em; }
  .name { font-size: clamp(19px, 6vw, 26px); text-wrap: balance; line-height: 1.12; }
  .chips { gap: 8px; flex-wrap: wrap; margin-top: 5px; }
  .change, .seatno { position: absolute; top: 8px; background: #070915cf; border: 1px solid #ffffff30; border-radius: 6px; padding: 4px 7px; }
  .change { right: 8px; color: #ffe0a3; font-size: 12px; }
  .friend { display: flex; flex-direction: column; gap: 12px; }
  .friend p { margin: 0; }
  .friend button { min-height: 54px; font-size: 17px; }
  .friend input { min-width: 0; }
  .opps { display: flex; flex-direction: column; gap: 8px; padding: 0; border: none; background: transparent; }
  .pod { display: grid; grid-template-columns: repeat(var(--opps),minmax(0,1fr)); gap: 7px; }
  .opp { display: flex; align-items: end; min-height: clamp(120px, 19svh, 165px); }
  .seatno { left: 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; }
  .caption { width: 100%; gap: 5px; padding: 32px 7px 9px; background: linear-gradient(transparent, #090e18ed 50%); }
  .oppname { font-size: 12px; font-weight: 650; line-height: 1.25; min-height: 2.5em; overflow-wrap: anywhere; }
  .seg { gap: 4px; background: var(--panel); padding: 4px; border-radius: 12px; }
  .seg button.primary { color: #ffe0a3; background: #342b21; border-color: #997748; }
  .seg button { padding: 0 6px; min-height: 38px; }
  .small.ghost { min-height: 36px; }
  footer { margin-top: auto; padding: 4px 0; text-align: center; }
  .linkish { background: none; border: 0; min-height: 0; padding: 0; color: var(--gold); font-size: inherit; text-decoration: underline; }
  .startbar { position: sticky; bottom: 0; padding: 8px 0 max(10px, env(safe-area-inset-bottom)); background: linear-gradient(transparent, var(--bg) 30%); }
  .startbtn { width: 100%; min-height: 54px; font-size: 17px; }
  .sect { margin: 12px 4px 2px; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--dim); }
  .item { text-align: left; background: none; border-color: transparent; width: 100%; }
  .item:not(:disabled):active { background: var(--panel2); }
  .sub { padding: 0 6px 4px; }
  .aboutbox { padding: 6px; line-height: 1.45; }
  @media (min-width: 1024px) and (min-height: 640px) {
    main {
      max-width: 1160px; padding: 32px; display: grid; align-content: center;
      grid-template-columns: 1.15fr 1fr; gap: 22px 28px;
      background: radial-gradient(ellipse closest-side, color-mix(in srgb, var(--accent) 14%, transparent), transparent);
    }
    .top, main > p, .resume, footer, .mode { grid-column: 1 / -1; }
    .mode { justify-self: center; width: 360px; }
    .top { gap: 16px; }
    h1 { font-size: 32px; }
    .mydeck { display: flex; border-radius: 20px; }
    .info { padding: 30px; gap: 10px; }
    .name { font-size: 34px; }
    .info .small { font-size: 15px; }
    .change { right: 18px; top: 18px; padding: 8px 14px; }
    .opps { gap: 16px; }
    .pod { gap: 12px; }
    .opp { min-height: clamp(205px, 30vh, 325px); }
    .caption { padding: 55px 12px 16px; gap: 9px; }
    .oppname { font-size: 15px; }
    .startbar { order: 1; position: static; padding: 0; grid-column: 1 / -1; justify-self: center; width: 360px; }
    footer { order: 2; }
  }
</style>
