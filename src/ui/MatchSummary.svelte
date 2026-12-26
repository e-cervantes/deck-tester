<script lang="ts">
  import { commandersOf } from './table';
  import { onMount } from 'svelte';
  import CommanderArt from './CommanderArt.svelte';
  import { type Session } from './session';

  let { session, names, decks, showImages, motion, onBoard, onShare, onRematch, onExit }: {
    session: Session;
    names: string[];
    decks: string[];
    showImages: boolean;
    motion: boolean;
    onBoard: () => void;
    onShare: () => Promise<boolean>;
    onRematch: () => void;
    onExit: () => void;
  } = $props();

  const game = $derived(session.state);
  const winner = $derived(game.winner);
  const seat = $derived(winner ?? session.me);
  const victory = $derived(winner === session.me);
  const last = $derived(session.actions.at(-1));
  const conceded = $derived(last?.type === 'Concede' ? last.seat : null);
  const friend = $derived(!!session.game.friend);
  let dialog: HTMLDialogElement;
  let message = $state('');
  onMount(() => dialog.showModal());
</script>

<dialog bind:this={dialog} class:motion class:victory class:draw={game.status === 'draw'}
  aria-label="Game over" data-testid="game-over" oncancel={onBoard}>
  <header>
    {#if showImages}
      <CommanderArt id={commandersOf(session.cfg.commanders, seat)[0]?.scryfallId} identity={game.players[seat]!.identity} />
    {/if}
    <div class="veil">
      <span class="turn">Turn {game.turn}</span>
      <h2 class="display">{game.status === 'draw' ? 'Draw' : victory ? 'Victory' : 'Defeat'}</h2>
      {#if game.status !== 'draw'}
        <strong>{victory ? 'You won' : `${names[seat]} won`} with {decks[seat]}</strong>
        {#if conceded !== null}<span class="small" data-testid="conceded">{conceded === session.me ? 'You conceded' : `${names[conceded]} conceded`}</span>{/if}
      {/if}
    </div>
  </header>
  <section>
    <table>
      <caption>Final standings</caption>
      <thead><tr><th>Player</th><th>Life</th><th>Spells</th><th>Lands</th><th>Abilities</th></tr></thead>
      <tbody>
        {#each session.stats as stats, i}
          <tr class:won={i === winner}>
            <th scope="row">{names[i]} {i === winner ? '♛' : ''}</th>
            <td>{game.players[i]!.life}</td><td>{stats.spells}</td><td>{stats.lands}</td><td>{stats.abilities}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="small dim">Spells cast, lands played and abilities activated.</p>
    <button class="primary gilded display" onclick={onRematch}>Play again</button>
    <div class="row">
      <button class="grow" onclick={onExit}>{friend ? 'Leave' : 'Change decks'}</button>
      <button class="grow" onclick={async () => (message = (await onShare()) ? 'Replay link copied.' : 'Could not copy the replay link.')}>Replay link</button>
    </div>
    {#if message}<p role="status">{message}</p>{/if}
    <button class="ghost" onclick={onBoard}>View board</button>
  </section>
</dialog>

<style>
  dialog {
    --accent: #ffa88e; width: min(420px, 94vw); max-height: 94dvh; padding: 0;
    border: 1px solid color-mix(in srgb, var(--accent) 60%, transparent);
    background: var(--panel); color: var(--text); text-align: center; border-radius: 20px;
    box-shadow: 0 16px 64px #000a; overflow-y: auto;
  }
  dialog::backdrop { background: #050710d9; }
  .victory { --accent: #ffe0a0; }
  .draw { --accent: #afdcff; }
  header { position: relative; background: radial-gradient(ellipse at top, #6a5260, #161827); }
  .veil {
    position: relative; padding: 25px 12px 12px; min-height: clamp(130px, 26vh, 220px);
    display: flex; flex-direction: column; justify-content: end; align-items: center;
    background: linear-gradient(transparent, #080b13c9 50%, var(--panel)); text-shadow: 0 2px 6px #000;
  }
  .turn { text-transform: uppercase; letter-spacing: .2em; font-size: 11px; font-weight: 700; }
  h2 { font-size: clamp(34px, 11vw, 48px); color: var(--accent); }
  section { padding: 0 14px 10px; display: grid; gap: 8px; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  caption { position: absolute; clip-path: inset(100%); }
  td, th { border-bottom: 1px solid var(--line); padding: 8px 0; }
  th:first-child { text-align: left; }
  thead { color: var(--dim); font-size: 11px; }
  .won { color: var(--gold); background: #e8c36a0c; }
  p { margin: 0 0 6px; }
  button { padding: 0 6px; }
  @media (prefers-reduced-motion: no-preference) {
    .motion { animation: reveal .36s ease-out; }
    .motion h2 { animation: title .72s ease-out; }
    @keyframes reveal { from { opacity: 0; transform: translateY(12px); } }
    @keyframes title { from { opacity: 0; transform: scale(1.18); } }
  }
</style>
