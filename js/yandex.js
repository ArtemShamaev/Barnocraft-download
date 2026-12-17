/* Included only by package-yandex.py. The platform supplies /sdk.js. */
(() => {
  const key = 'barnocraft.special-cases.v1';
  let sdk, busy = false, platformPause = false, playing = false, reported = false, cases = 0;
  try { cases = Math.max(0, parseInt(localStorage.getItem(key), 10) || 0); } catch {}
  function changeCases(delta) {
    cases += delta;
    try { localStorage.setItem(key, String(cases)); } catch {}
  }
  function sync() {
    const paused = busy || platformPause || document.hidden;
    if (paused !== api.paused) {
      api.paused = paused;
      BC.suspendAudio?.(paused);
      const game = BC.game;
      if (paused && game?.touch) {
        game.releaseMovement();
        game.breakHeld = false;
        game.touch.reset();
      }
    }
    const running = playing && !paused;
    if (sdk && reported !== running) {
      reported = running;
      try { sdk.features.GameplayAPI?.[running ? 'start' : 'stop'](); } catch {}
    }
  }
  const api = BC.yandex = {
    paused: false,
    get cases() { return cases; },
    playing(value) { playing = value; sync(); },
    async ready() {
      await init;
      sdk?.features.LoadingAPI?.ready();
      sync();
    },
    claim(inventory) {
      if (!cases) return 'Нет кейсов';
      const trial = new BC.Inventory();
      trial.restore(inventory.snapshot());
      if (trial.add('IRON_INGOT',3) || trial.add('BREAD',4) || trial.add('TORCH',8))
        return 'Освободите место. Кейс сохранён';
      inventory.slots = trial.slots;
      changeCases(-1);
      return 'Получено 3 слитка железа, 4 хлеба и 8 факелов';
    },
    interstitial() { advertise(false); },
    reward() { advertise(true); }
  };
  document.addEventListener('visibilitychange',sync);
  for (const type of ['pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup','keydown','keyup','wheel'])
    window.addEventListener(type, event => {
      if (api.paused) { event.stopImmediatePropagation(); event.preventDefault(); }
    }, {capture:true, passive:false});
  const init = (async () => {
    try {
      sdk = await YaGames.init();
      sdk.on('game_api_pause', () => { platformPause = true; sync(); });
      sdk.on('game_api_resume', () => { platformPause = false; sync(); });
    } catch (e) { console.warn('Яндекс Игры недоступны',e); }
  })();
  function advertise(rewarded) {
    if (api.paused) return;
    busy = true;
    sync();
    let done = false, earned = false;
    function finish(failed) {
      if (done) return;
      done = true;
      busy = false;
      sync();
      if (rewarded) {
        const game = BC.game;
        game.message = earned ? 'Кейс получен. Откройте его в меню паузы' :
          failed ? 'Реклама недоступна. Попробуйте позже' : 'Видео не досмотрено';
        game.show(game.world ? 'PAUSE' : 'MAIN');
      }
    }
    const callbacks = {
      onOpen: sync, onError: () => finish(true), onClose: () => finish(false),
      onOffline: () => finish(true)
    };
    if (rewarded) callbacks.onRewarded = () => {
      if (done || earned) return;
      earned = true;
      changeCases(1);
    };
    try {
      const result = sdk.adv[rewarded ? 'showRewardedVideo' : 'showFullscreenAdv']({callbacks});
      result?.catch?.(callbacks.onError);
    } catch { finish(true); }
  }
})();
