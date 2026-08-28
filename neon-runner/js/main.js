// NEON RUNNER — boot, canvas scaling, fixed-timestep loop, pointer routing.

(() => {
  let canvas;

  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / CFG.W, vh / CFG.H);
    canvas.style.width = Math.floor(CFG.W * s) + 'px';
    canvas.style.height = Math.floor(CFG.H * s) + 'px';
  }

  // Map a client-space point into internal 320x180 coordinates
  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * CFG.W,
      y: (e.clientY - r.top) / r.height * CFG.H,
    };
  }

  function boot() {
    canvas = document.getElementById('game');
    Sprites.build();
    Input.init();
    Game.init(canvas);
    fit();

    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', () => setTimeout(fit, 120));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

    canvas.addEventListener('pointerdown', (e) => {
      Sound.unlock();
      const p = canvasPoint(e);
      Game.pointerDown(p.x, p.y);
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    // avoid double-tap zoom on iOS
    document.addEventListener('dblclick', (e) => e.preventDefault());

    // auto-pause when the tab loses focus
    const autoPause = () => {
      Input.reset();
      if (Game.state === 'play') Game.state = 'pause';
    };
    window.addEventListener('blur', autoPause);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) autoPause();
    });

    const boot = document.getElementById('boot');
    if (boot) {
      boot.classList.add('gone');
      setTimeout(() => boot.remove(), 500);
    }

    // fixed-timestep loop
    let last = performance.now(), acc = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;
      acc += dt;
      let ran = false;
      while (acc >= CFG.STEP) {
        Game.update(CFG.STEP);
        acc -= CFG.STEP;
        ran = true;
      }
      if (ran) Input.endFrame();
      Game.render();
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
