(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const current = document.querySelector('meta[name="cache-version"]').content;
  const version = document.querySelector('meta[name="app-version"]').content;
  const supported = window.isSecureContext && /^https?:$/.test(location.protocol) &&
    'serviceWorker' in navigator;
  let available, registration, checking;

  function showRelease(info) {
    if (info.release.localeCompare(current, 'en', {numeric:true}) <= 0) return;
    available = info;
    $('appVersion').textContent = '更新あり ↻';
    $('appVersion').classList.add('has-update');
    $('appVersion').setAttribute('aria-label','新版があります。アプリの更新を確認');
    $('updateMessage').textContent = 'v'+info.version+' の準備ができました。使用中は v'+version+' です。';
    $('updateNotice').hidden = $('applyUpdate').hidden = false;
  }

  async function installedRelease() {
    const worker = navigator.serviceWorker.controller || registration?.active;
    if (!worker) return;
    const ports = new MessageChannel();
    const info = await new Promise(resolve => {
      const timer = setTimeout(() => resolve(null), 1500);
      ports.port1.onmessage = event => { clearTimeout(timer); resolve(event.data); };
      worker.postMessage('get-release', [ports.port2]);
    });
    ports.port1.close();
    if (info) showRelease(info);
    return info;
  }

  function waitForInstall(worker) {
    if (!worker) return;
    return new Promise((resolve,reject) => {
      const changed = () => {
        if (!['activated','redundant'].includes(worker.state)) return;
        worker.removeEventListener('statechange',changed);
        if (worker.state === 'activated') resolve();
        else reject(new Error('Offline installation did not finish'));
      };
      worker.addEventListener('statechange',changed);
      changed();
    });
  }

  async function check() {
    if (checking) return checking;
    if (!supported) {
      $('updateMessage').textContent = '公開サイトを開くと更新を確認できます。';
      return;
    }
    if (!available) $('updateMessage').textContent = '新版を確認しています…';
    checking = (async () => {
      try {
        registration = await connect();
        // An installed update is available even when the network has gone away.
        await installedRelease();
        await registration.update();
        await waitForInstall(registration.installing || registration.waiting);
        const info = await installedRelease();
        if (!available) $('updateMessage').textContent = info ?
          'v'+version+' を使用中です。最新版です。' : 'オフライン起動の準備中です。もう一度確認してください。';
      } catch {
        if (!available) $('updateMessage').textContent =
          '更新を確認できませんでした。接続後、版番号を押して再確認できます。';
      }
    })();
    try { await checking; } finally { checking = null; }
  }

  let connecting;
  function connect() {
    if (!connecting) connecting = navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      .catch(error => { connecting = null; throw error; });
    return connecting;
  }

  $('appVersion').onclick = () => { $('updateDialog').showModal(); check(); };
  $('applyUpdate').onclick = () => {
    if (!available) return;
    const target = new URL(location.href);
    target.searchParams.set('v',available.release);
    location.replace(target.href);
  };
  if (!supported) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { installedRelease().catch(()=>{}); });
  window.addEventListener('load',check);
  window.addEventListener('online',check);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  navigator.serviceWorker.ready.then(() => {
    const status = $('offlineStatus');
    status.textContent = 'オフラインで起動できます。';
    if (!matchMedia('(display-mode: standalone)').matches && !navigator.standalone)
      status.textContent += ' ホーム画面への追加はブラウザのメニュー、iPhoneでは共有メニューから行えます。';
    status.hidden = false;
  });
})();
