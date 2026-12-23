import type { Aim, Gesture } from './mobileDrag';

/** A quick tap keeps the normal button action. Holding only inspects, even on release. */
export function inspectTouch(node: HTMLElement, show: (id?: number) => void, gesture?: Gesture) {
  let timer: ReturnType<typeof setTimeout>;
  let pointer: number | undefined;
  let startX = 0, startY = 0;
  let source: number | undefined;
  let dragging = false;
  const aim = (e: PointerEvent): Aim => ({ id: source!, startX, startY, x: e.clientX, y: e.clientY });
  let holding = false;
  let scrollStart = 0;
  let sliding = false;
  let suppressClick = false;

  function finish() {
    clearTimeout(timer);
    if (holding) show();
    if (dragging) gesture?.move();
    dragging = sliding = holding = false;
    source = undefined;
    pointer = undefined;
  }

  function down(e: PointerEvent) {
    suppressClick = false;
    if (!e.isPrimary || e.pointerType === 'mouse') return;
    finish();
    scrollStart = node.scrollLeft;
    const tile = (e.target as Element).closest<HTMLElement>('[data-peek]');
    if (!tile) return;
    const id = Number(tile.dataset.peek);
    if (e.pointerType === 'touch' && gesture?.canStart(id)) source = id;
    startX = e.clientX;
    startY = e.clientY;
    pointer = e.pointerId;
    timer = setTimeout(() => {
      if (!tile.isConnected) return;
      holding = suppressClick = true;
      show(Number(tile.dataset.peek));
    }, 320);
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (!holding) {
      // Lock direction before the hold timer. Horizontal travel still scrolls crowded rows.
      if (dragging || (source !== undefined && !sliding && startY - e.clientY > Math.max(9, Math.abs(e.clientX - startX)))) {
        clearTimeout(timer);
        dragging = suppressClick = true;
        gesture?.move(aim(e));
        return;
      }
      if (sliding || Math.hypot(e.clientX - startX, e.clientY - startY) > 9) {
        if (!node.classList.contains('hand')) return finish();
        clearTimeout(timer);
        sliding = suppressClick = true;
        node.scrollLeft = scrollStart + startX - e.clientX;
      }
      return;
    }
    // Touch implicitly captures the first button. Hit-test the new position along the fan.
    const next = document.elementFromPoint(e.clientX, startY)?.closest<HTMLElement>('[data-hid]');
    if (next && node.contains(next)) show(Number(next.dataset.hid));
  }

  function up(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (holding || dragging) e.stopPropagation();
    if (dragging) gesture?.drop(aim(e));
    finish();
  }

  function click(e: MouseEvent) {
    if (!suppressClick || !e.detail) return;
    suppressClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function menu(e: MouseEvent) {
    if (holding || dragging) e.preventDefault();
  }

  const controller = new AbortController();
  const opts = { signal: controller.signal };
  node.addEventListener('pointerdown', down, opts);
  node.addEventListener('pointermove', move, opts);
  node.addEventListener('pointerup', up, opts);
  node.addEventListener('pointercancel', finish, opts);
  node.addEventListener('click', click, { ...opts, capture: true });
  node.addEventListener('contextmenu', menu, opts);
  window.addEventListener('blur', finish, opts);
  if (gesture) window.addEventListener('resize', finish, opts);
  return () => { finish(); controller.abort(); };
}
