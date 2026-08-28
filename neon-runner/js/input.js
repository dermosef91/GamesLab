// NEON RUNNER — unified keyboard + touch input.
// Held state: left/right/down/jump. Edge state (one frame): jumpPressed,
// pausePressed, menu navigation. Touch buttons support multi-touch and sliding
// a thumb between the left/right buttons.

const Input = (() => {
  const held = { left: false, right: false, down: false, up: false, jump: false };
  const edge = { jump: false, pause: false, up: false, down: false, left: false, right: false, confirm: false, mute: false, full: false };

  // pointerId -> button key currently pressed via touch
  const touchPtr = new Map();
  let btnRects = [];   // {el, k}
  let touchSeen = false;

  function press(k) {
    if (!held[k] && (k === 'jump')) edge.jump = true;
    if (k === 'jump') edge.confirm = true;
    if (k === 'left') edge.left = true;
    if (k === 'right') edge.right = true;
    if (k === 'down') edge.down = true;
    if (k === 'up') edge.up = true;
    held[k] = true;
  }
  function release(k) { held[k] = false; }

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowDown: 'down', KeyS: 'down',
    ArrowUp: 'up', KeyW: 'up',
    Space: 'jump', KeyZ: 'jump', KeyJ: 'jump',
  };

  function onKeyDown(e) {
    if (e.code === 'KeyP' || e.code === 'Escape') { edge.pause = true; e.preventDefault(); return; }
    if (e.code === 'KeyM') { edge.mute = true; e.preventDefault(); return; }
    if (e.code === 'KeyF') { edge.full = true; e.preventDefault(); return; }
    if (e.code === 'Enter') { edge.confirm = true; e.preventDefault(); return; }
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    press(k);
    // Up arrow also jumps (classic)
    if (k === 'up') press('jump');
  }
  function onKeyUp(e) {
    const k = KEYMAP[e.code];
    if (!k) return;
    release(k);
    if (k === 'up') release('jump');
  }

  // ---- touch buttons ----

  function refreshRects() {
    btnRects = [];
    document.querySelectorAll('#controls .btn').forEach((el) => {
      btnRects.push({ el, k: el.dataset.k });
    });
  }

  function btnAt(x, y) {
    for (const b of btnRects) {
      const r = b.el.getBoundingClientRect();
      // generous 8px halo around each button
      if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return b;
    }
    return null;
  }

  function setTouchTarget(id, b) {
    const prev = touchPtr.get(id);
    const prevK = prev ? prev.k : null;
    const nextK = b ? b.k : null;
    if (prevK === nextK) return;
    if (prev) {
      prev.el.classList.remove('on');
      // only release if no other pointer holds the same key
      let still = false;
      touchPtr.forEach((v, vid) => { if (vid !== id && v.k === prevK) still = true; });
      if (!still) release(prevK);
    }
    if (b) {
      b.el.classList.add('on');
      press(b.k);
      touchPtr.set(id, b);
    } else {
      touchPtr.delete(id);
    }
  }

  function markTouchDevice() {
    if (touchSeen) return;
    touchSeen = true;
    document.body.classList.add('touch');
    refreshRects();
  }

  function initTouch() {
    const controls = document.getElementById('controls');
    if (!controls) return;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) markTouchDevice();
    window.addEventListener('touchstart', markTouchDevice, { passive: true, once: true });

    const down = (e) => {
      if (e.pointerType === 'mouse') return;
      markTouchDevice();
      Sound.unlock();
      const b = btnAt(e.clientX, e.clientY);
      if (b) { e.preventDefault(); setTouchTarget(e.pointerId, b); }
    };
    const move = (e) => {
      if (!touchPtr.has(e.pointerId)) return;
      const b = btnAt(e.clientX, e.clientY);
      // keep holding previous button if finger drifts into dead space between buttons
      if (b) setTouchTarget(e.pointerId, b);
    };
    const up = (e) => { setTouchTarget(e.pointerId, null); };

    window.addEventListener('pointerdown', down, { passive: false });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    window.addEventListener('resize', refreshRects);
  }

  function init() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('keydown', () => Sound.unlock(), { once: true });
    initTouch();
    refreshRects();
  }

  // clear all edges — called once per rendered frame after updates ran
  function endFrame() {
    for (const k in edge) edge[k] = false;
  }
  // drop everything (window blur / state transitions)
  function reset() {
    for (const k in held) held[k] = false;
    for (const k in edge) edge[k] = false;
    touchPtr.forEach((b) => b.el.classList.remove('on'));
    touchPtr.clear();
  }

  return {
    init, endFrame, reset,
    get left() { return held.left; },
    get right() { return held.right; },
    get down() { return held.down; },
    get jumpHeld() { return held.jump; },
    get jumpPressed() { return edge.jump; },
    get pausePressed() { return edge.pause; },
    get confirmPressed() { return edge.confirm; },
    get mutePressed() { return edge.mute; },
    get fullPressed() { return edge.full; },
    get navUp() { return edge.up; },
    get navDown() { return edge.down; },
    get navLeft() { return edge.left; },
    get navRight() { return edge.right; },
    get isTouch() { return touchSeen; },
  };
})();
