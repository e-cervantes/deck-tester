<script lang="ts">
  import { chime, mat, mats, sound, unlockAudio } from './preferences';

  function toggle() {
    $sound = !$sound;
    localStorage.setItem('deck-tester:sound', $sound ? 'on' : 'off');
    if ($sound) {
      unlockAudio();
      chime('turn');
    }
  }
</script>

<div class="settings">
  <label>Playmat
    <select value={$mat} onchange={(e) => {
      $mat = e.currentTarget.value;
      localStorage.setItem('deck-tester:mat', $mat);
    }}>
      {#each mats as name}<option>{name}</option>{/each}
    </select>
  </label>
  <button aria-pressed={$sound} onclick={toggle}>Sound effects <b>{$sound ? 'On' : 'Off'}</b></button>
</div>

<style>
  .settings { display: grid; gap: 8px; }
  label, button { display: flex; gap: 8px; justify-content: space-between; align-items: center; }
  select { width: auto; min-width: 0; padding: 0 6px; }
  b { color: var(--dim); }
  [aria-pressed=true] b { color: var(--gold); }
</style>
