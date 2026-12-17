(async () => {
  if (location.protocol === 'file:') return;
  const notice = document.createElement('div');
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:fixed;bottom:max(12px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:#102332ee;color:#fff;padding:6px 12px;font:13px monospace;text-align:center;pointer-events:none;width:max-content;max-width:85%';
  function show(message) {
    notice.textContent = message;
    document.body.append(notice);
  }
  try {
    if (!navigator.serviceWorker) {
      show('Для офлайн-игры откройте сайт через HTTPS');
      return;
    }
    const first = !navigator.serviceWorker.controller;
    const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (first) show('Загрузка для игры без интернета…');
    const registration = await navigator.serviceWorker.register('./sw.js');
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) throw Error('Нет Service Worker');
    await new Promise((resolve, reject) => {
      function check() {
        if (worker.state === 'activated' || worker.state === 'installed') resolve();
        if (worker.state === 'redundant') reject(Error('Не удалось сохранить файлы'));
      }
      worker.addEventListener('statechange', check);
      check();
    });
    if (!first && registration.waiting) show('Обновление загружено. Закройте все окна игры и откройте снова');
    else if (first || (installed && navigator.onLine)) show('Готово к игре без интернета');
  } catch (error) {
    console.warn(error);
    show('Не удалось загрузить игру для офлайн-режима. Повторите при подключении к сети');
  } finally {
    setTimeout(() => notice.remove(), 5000);
  }
})();
