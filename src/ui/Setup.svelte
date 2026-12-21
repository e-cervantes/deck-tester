<script lang="ts">
  import { deckCoverage, type DeckEntry } from '../data/library';
  import { COLORS } from '../engine';
  import type { Library } from './data';
  import { loadLibrary } from './data';
  import { images } from './images';
  import { encodeDeck, linkFor, type SharedGame } from './share';
  import { updatePrecons } from './update';

  interface Props {
    lib: Library;
    notice?: string;
    onStart: (g: SharedGame) => void;
    onLibrary: (l: Library) => void;
  }
  let { lib, notice = '', onStart, onLibrary }: Props = $props();

  const SAVED = 'deck-tester:setup';
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED) ?? '{}') as { slots?: string[]; level?: 1 | 2 };
    } catch {
      return {};
    }
  })();

  const practice = lib.decks.filter((d) => d.kind === 'practice');
  const fallback = (i: number) => practice[i % practice.length]?.id ?? lib.decks[i]?.id ?? '';
  let slots = $state<string[]>(
    (saved.slots?.length === 4 && saved.slots.every((id) => lib.decks.some((d) => d.id === id))
      ? saved.slots
      : [fallback(1), fallback(5), fallback(9), fallback(13)]) as string[],
  );
  let level = $state<1 | 2>(saved.level ?? 2);
  let slot = $state(0);
  let tab = $state<'all' | 'practice' | 'precon'>('all');
  let query = $state('');
  let status = $state('');
  let busy = $state(false);

  const coverage = new Map<string, ReturnType<typeof deckCoverage>>();
  const cov = (d: DeckEntry) => {
    let c = coverage.get(d.id);
    if (!c) coverage.set(d.id, (c = deckCoverage(d, lib.cards)));
    return c;
  };

  const shown = $derived(
    lib.decks
      .filter((d) => (tab === 'all' ? true : tab === 'practice' ? d.kind === 'practice' || d.id.startsWith('custom-') : d.kind === 'precon'))
      .filter((d) => {
        const q = query.trim().toLowerCase();
        return !q || d.name.toLowerCase().includes(q) || d.commanders.join(' ').toLowerCase().includes(q) || d.code.toLowerCase() === q;
      })
      .slice(0, 120),
  );
  const deckById = (id: string) => lib.decks.find((d) => d.id === id);

  function pip(identity: string[]) {
    return COLORS.filter((c) => identity.includes(c)).join('') || '—';
  }

  function randomize() {
    const pool = lib.decks.filter((d) => d.id !== slots[0]);
    for (let i = 1; i < 4; i++) slots[i] = pool[Math.floor(Math.random() * pool.length)]!.id;
  }

  function start() {
    localStorage.setItem(SAVED, JSON.stringify({ slots, level }));
    const custom = slots.map(deckById).filter((d): d is DeckEntry => !!d && d.id.startsWith('custom-'));
    onStart({ v: 1, seed: Math.floor(Math.random() * 2 ** 31), decks: [...slots], level, actions: [], custom });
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
    for (const id of slots) {
      const d = deckById(id);
      if (!d) continue;
      for (const n of [...d.commanders, ...d.cards.map((c) => c[0])]) {
        const sid = lib.cards[n]?.scryfallId;
        if (sid) ids.add(sid);
      }
    }
    const all = [...ids];
    let done = 0;
    let failed = 0;
    for (const id of all) {
      const url = await images.get(id, 'small');
      if (!url) failed++;
      status = `Downloading card images ${++done}/${all.length}…`;
    }
    status = failed ? `Done, ${failed} image(s) unavailable (offline or not found).` : `All ${all.length} card images saved for offline use.`;
    busy = false;
  }

  async function shareApp() {
    const url = location.href.split('#')[0] as string;
    if (navigator.share) await navigator.share({ title: 'Deck Tester', text: 'Offline Commander deck tester', url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url);
      status = 'Link copied.';
    }
  }

  async function shareDeck() {
    const d = deckById(slots[slot] as string);
    if (!d) return;
    const url = linkFor(await encodeDeck(d));
    if (navigator.share) await navigator.share({ title: d.name, url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url);
      status = 'Deck link copied.';
    }
  }
</script>

<main>
  <header>
    <h1>Deck Tester</h1>
    <p class="dim small">Commander pod vs 3 bots. Works offline.</p>
  </header>
  {#if notice}<p class="chip good">{notice}</p>{/if}

  <section class="seats">
    {#each slots as id, i}
      {@const d = deckById(id)}
      <button class="seat" class:active={slot === i} onclick={() => (slot = i)}>
        <span class="small dim">{i === 0 ? 'You' : `Bot ${i}`}</span>
        <span class="ellipsis">{d?.name ?? 'Pick a deck'}</span>
      </button>
    {/each}
  </section>

  <div class="row">
    <button class="grow" onclick={randomize}>Random opponents</button>
    <select class="level" bind:value={level} aria-label="Bot level">
      <option value={1}>Bots: normal</option>
      <option value={2}>Bots: smart</option>
    </select>
  </div>

  <div class="row tabs">
    {#each [['all', 'All'], ['practice', 'Practice'], ['precon', 'Precons']] as const as [k, label]}
      <button class="grow" class:primary={tab === k} onclick={() => (tab = k)}>{label}</button>
    {/each}
  </div>
  <input type="search" placeholder="Search deck or commander" bind:value={query} />

  <ul class="decks">
    {#each shown as d (d.id)}
      {@const c = cov(d)}
      <li>
        <button class="deck" class:chosen={slots[slot] === d.id} onclick={() => (slots[slot] = d.id)}>
          <span class="grow">
            <b class="ellipsis" style="display:block">{d.name}</b>
            <span class="small dim ellipsis" style="display:block">{d.commanders[0]} · {d.code} · {pip(d.identity)}</span>
          </span>
          {#if c.fully}<span class="chip good">✓ supported</span>{:else}<span class="chip warn">{Math.round((100 * c.supported) / c.total)}%</span>{/if}
        </button>
      </li>
    {/each}
    {#if shown.length === 0}<li class="dim">No decks match.</li>{/if}
  </ul>
  <p class="small dim">
    ✓ means every card's rules are implemented. A percentage is the share of cards implemented; the rest play as plain
    creatures or do nothing (marked ⚠ in game).
  </p>

  <div class="row more">
    <button class="grow" disabled={busy} onclick={update}>Update precon list</button>
    <button class="grow" disabled={busy} onclick={downloadImages}>Download images</button>
  </div>
  <div class="row more">
    <button class="grow" onclick={shareDeck}>Share deck</button>
    <button class="grow" onclick={shareApp}>Share app</button>
  </div>
  {#if status}<p class="small" role="status">{status}</p>{/if}

  <footer class="small dim">
    Deck Tester is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
    Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Free and
    non-commercial. Images load from Scryfall on your device and are never bundled. Card data:
    MTGJSON{lib.meta ? ` (built ${lib.meta.built})` : ''}. Software under the MIT license.
  </footer>
</main>

<div class="startbar">
  <button class="primary" onclick={start} disabled={slots.some((id) => !deckById(id))}>Start game</button>
</div>

<style>
  main { padding: 14px 14px 90px; display: flex; flex-direction: column; gap: 10px; min-height: 100%; }
  .seats { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .seat { display: flex; flex-direction: column; align-items: flex-start; padding: 6px 10px; min-height: 52px; text-align: left; overflow: hidden; }
  .seat.active { border-color: var(--gold); box-shadow: 0 0 0 1px var(--gold); }
  .tabs button { padding: 0 6px; }
  .level { width: auto; flex: none; }
  button { white-space: nowrap; }
  .decks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .deck { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 6px 10px; min-height: 52px; }
  .deck.chosen { border-color: var(--gold); }
  .more button { padding: 0 8px; }
  .startbar { position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); width: min(100%, 560px); padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: linear-gradient(transparent, var(--bg) 35%); }
  .startbar button { width: 100%; min-height: 50px; font-size: 16px; }
  footer { margin-top: 6px; }
</style>
