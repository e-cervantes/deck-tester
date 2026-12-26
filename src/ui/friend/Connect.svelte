<script lang="ts">
  import { onMount } from 'svelte';
  import { decodeCode, type Code } from './code';
  import { host, join, type Dial } from './rtc';
  import type { Wire } from './link';
  import QrCode from './QrCode.svelte';
  import QrScan from './QrScan.svelte';

  /** The two scans that connect two phones: the host shows a code and scans the reply; the other one scans, then shows. */
  let { hosting, again = false, onWire, onClose }: {
    hosting: boolean;
    /** Connecting again in the middle of a game. */
    again?: boolean;
    onWire: (wire: Wire) => void;
    onClose: () => void;
  } = $props();

  let phase = $state<'start' | 'show' | 'scan' | 'wait'>('start');
  let code = $state('');
  let error = $state('');
  let camera = $state.raw<MediaStream | null>(null);
  let pasted = $state('');
  let typing = $state(false);
  let copied = $state(false);
  let dial: Dial | null = null;
  let gone = false;
  let slow = $state(false);

  // The camera is asked for first, by both: they need it to scan, and browsers give a page with camera access
  // the phone's real address on the network instead of a stand-in name that some networks cannot find.
  async function openCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } });
      if (gone) stream.getTracks().forEach((t) => t.stop());
      else camera = stream;
    } catch {
      typing = true;
    }
  }

  function take(d: Dial) {
    if (gone) return d.close();
    dial?.close();
    dial = d;
    code = d.code;
    void d.wire.then((wire) => {
      if (gone || dial !== d) return wire.close();
      dial = null; // the link owns it now
      onWire(wire);
    });
  }

  async function begin() {
    error = '';
    await openCamera();
    if (gone) return;
    if (!hosting) return void (phase = 'scan');
    try {
      take(await host(__APP_VERSION__));
      phase = 'show';
    } catch (e) {
      error = (e as Error).message;
    }
  }

  let working = false;
  async function read(text: string) {
    if (working || phase !== 'scan') return;
    const c: Code | null = decodeCode(text);
    if (!c) return void (error = 'That is not a Deck Tester code.');
    if (c.kind !== (hosting ? 'join' : 'host')) {
      return void (error = hosting ? 'That is a host code. Your friend must tap Join and scan your code first.' : 'That is a reply code. Scan the code on the host\'s phone.');
    }
    if (c.version !== __APP_VERSION__) {
      return void (error = `Your friend has version ${c.version} and you have ${__APP_VERSION__}. Open the app online on both phones to update it, then try again.`);
    }
    working = true;
    error = '';
    try {
      if (hosting) {
        await dial?.answer(c);
        phase = 'wait';
        setTimeout(() => (slow = true), 12_000);
      } else {
        take(await join(c, __APP_VERSION__));
        phase = 'show';
      }
    } catch (e) {
      error = (e as Error).message;
    }
    working = false;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      error = 'Could not copy the code.';
    }
  }

  function restart() {
    slow = copied = false;
    pasted = code = '';
    dial?.close();
    dial = null;
    camera?.getTracks().forEach((t) => t.stop());
    camera = null;
    phase = 'start';
    void begin();
  }

  onMount(() => {
    void begin();
    return () => {
      gone = true;
      dial?.close();
      camera?.getTracks().forEach((t) => t.stop());
    };
  });

  const step = $derived(phase === 'start' ? 0 : (phase === 'scan') === hosting || phase === 'wait' ? 2 : 1);
</script>

<div class="connect" role="dialog" aria-label={hosting ? 'Host a game' : 'Join a game'} data-testid="connect" data-phase={phase}>
  <header class="row">
    <h2 class="grow display">{again ? 'Connect again' : hosting ? 'Host a game' : 'Join a game'}</h2>
    <button class="ghost" onclick={onClose} aria-label="Cancel connecting">✕</button>
  </header>

  {#if phase === 'start'}
    <p class="dim">{error ? '' : 'Allow the camera, to scan your friend\'s code.'}</p>
  {:else if phase === 'show'}
    <p><b>Step {step} of 2.</b> {hosting ? 'Your friend taps Join and scans this code.' : 'Now your friend scans this reply.'}</p>
    <QrCode text={code} />
    {#if hosting}
      <button class="primary big" onclick={() => ((error = ''), (phase = 'scan'))}>Next: scan the reply</button>
    {:else}
      <p class="dim small">The game opens by itself once the host has scanned it. Keep this screen open.</p>
    {/if}
    <button class="ghost small" onclick={copy}>{copied ? 'Copied' : 'Can\'t scan? Copy the code'}</button>
  {:else if phase === 'scan'}
    <p><b>Step {step} of 2.</b> {hosting ? 'Scan the reply on your friend\'s phone.' : 'Scan the code on the host\'s phone.'}</p>
    {#if camera}<QrScan stream={camera} onText={read} />
    {:else}<p class="dim">No camera. Allow it in your browser's settings, or paste the code your friend copied.</p>{/if}
    {#if typing || !camera}
      <textarea rows="4" bind:value={pasted} placeholder="Paste the code" aria-label="Code from your friend"></textarea>
      <button class="primary" disabled={!pasted.trim()} onclick={() => read(pasted)}>Use this code</button>
    {:else}
      <button class="ghost small" onclick={() => (typing = true)}>Paste a code instead</button>
    {/if}
    {#if hosting}<button class="ghost small" onclick={() => ((error = ''), (phase = 'show'))}>‹ Show my code</button>{/if}
  {:else}
    <p>Connecting…</p>
    {#if slow}
      <p class="small">This is taking long. Check that both phones are on the same Wi-Fi. Some public Wi-Fi keeps phones apart: turn on a hotspot on one phone and join it with the other.</p>
      <button class="primary" onclick={restart}>Start again</button>
    {/if}
  {/if}

  {#if error}
    <p class="warn" role="alert">{error}</p>
    {#if phase === 'start'}<button class="primary" onclick={restart}>Try again</button>{/if}
  {/if}
  <p class="dim small tip">Both phones must be on the same Wi-Fi, or one on the other's hotspot. No internet needed.</p>
</div>

<style>
  .connect {
    position: fixed; inset: 0; z-index: 40; overflow-y: auto; background: var(--bg, #12141a); max-width: 560px; margin: 0 auto;
    display: flex; flex-direction: column; gap: 12px; text-align: center;
    padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  h2 { font-size: 18px; margin: 0; text-align: left; }
  p { margin: 0; }
  .big { min-height: 54px; }
  .warn { color: #ffb59c; }
  .tip { margin-top: auto; }
  textarea { width: 100%; box-sizing: border-box; font: 12px monospace; background: var(--panel); color: var(--text); border: 1px solid var(--line); border-radius: 10px; padding: 8px; }
  /* A phone on its side: the code or the camera on the left at full height, the rest beside it. */
  @media (orientation: landscape) and (max-height: 520px) {
    .connect { display: grid; grid-template-columns: auto minmax(0, 1fr); align-content: start; max-width: 740px; }
    .connect > header { grid-column: 1 / -1; }
    .connect > :global(*) { grid-column: 2; }
    .connect > :global([data-testid='qr']), .connect > :global(.view) { grid-column: 1; grid-row: 2 / span 7; }
  }
  @media (min-width: 1024px) and (min-height: 640px) { .connect { padding: 32px; box-shadow: 0 0 0 100vw #04070dee; } }
</style>
