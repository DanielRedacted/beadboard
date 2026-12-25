// Touchscreens on Linux/ChromeOS. WebKitGTK before 2.52 sends no pointer events for a finger: it scrolls on a drag,
// zooms the whole window on a pinch and turns a tap into a mouse click. For an element that handles its own gestures,
// ownTouch() blocks the engine's and replays each finger as a pointer event. Engines that do send touch pointer events
// (WebView2, WKWebView, WebKitGTK 2.52+) only get the blocking.
const AS = { touchstart: 'pointerdown', touchmove: 'pointermove', touchend: 'pointerup', touchcancel: 'pointercancel' };
const replayed = new Map(); // pointerId -> element, for the fingers being replayed now
let real = false; // has this engine sent a touch pointer event of its own?

const send = (el, type, id, t) => el.dispatchEvent(new PointerEvent(type, {
  pointerId: id, pointerType: 'touch', clientX: t.clientX, clientY: t.clientY,
  button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0, bubbles: true, cancelable: true,
}));

addEventListener('pointerdown', e => {
  if (real || !e.isTrusted || e.pointerType !== 'touch') return;
  real = true;
  // Should an engine report a finger after its touch event, drop the copy so one finger never counts as two.
  for (const [id, el] of replayed) send(el, 'pointercancel', id, e);
  replayed.clear();
}, true);

export function ownTouch(el) {
  for (const [type, as] of Object.entries(AS)) el.addEventListener(type, e => {
    if (e.cancelable) e.preventDefault();
    if (real) return;
    for (const t of e.changedTouches) {
      const id = 1000 + t.identifier;
      if (as === 'pointerdown') replayed.set(id, el);
      else if (as !== 'pointermove') replayed.delete(id);
      send(el, as, id, t);
    }
  }, { passive: false });
}

// Touch mode follows the pointer in use. A mouse event right after a touch is the engine's stand-in for that tap, not a mouse.
export function watchTouch(set) {
  let last = -1e9;
  for (const t of ['touchstart', 'touchend']) addEventListener(t, () => { last = performance.now(); set(true); }, true);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') set(true); else if (performance.now() - last > 1000) set(false); }, true);
}
