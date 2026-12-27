const choose = document.querySelector('#choose');
const input = document.querySelector('#archive');
const status = document.querySelector('#status');
const canvas = document.querySelector('#canvas');

function show(text) {
  status.hidden = false;
  status.textContent = text;
}

function localPack(file, basePack) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./import/import-worker.mjs', {type: 'module'});
    worker.onerror = () => reject(new Error('Unable to load the importer. Reload and try again.'));
    worker.onmessage = ({data}) => {
      if (data.pack) resolve(data.pack);
      else reject(new Error('Unable to read this archive. Choose a complete WHDLoad v1.8 or Meynaf HD v1.9 installation.'));
    };
    worker.postMessage({file, basePack}, [basePack]);
  });
}

choose.onclick = () => input.click();
input.onchange = async () => {
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  choose.disabled = true;
  try {
    show('Loading HD resources…');
    const response = await fetch('./index.pck');
    if (!response.ok) throw new Error('Could not load HD resources. Please try again.');
    const base = await response.arrayBuffer();
    show('Reading the game files on this device…');
    const pack = await localPack(file, base);
    show('Starting the remake…');
    const engine = new Engine({executable:'index', canvas, canvasResizePolicy:2,
      args:['--main-pack','index.pck'], focusCanvas:true});
    await Promise.all([engine.init('index'), engine.preloadFile(new Uint8Array(pack), 'index.pck')]);
    await engine.start();
    document.querySelector('#setup').hidden = true;
    canvas.focus();
    const deadline = performance.now() + 60000;
    const reportBoot = () => {
      if (!window.__edV2GameReady) {
        if (performance.now() < deadline) setTimeout(reportBoot, 250);
        return;
      }
      if (window.__edV2BootStatus?.ok) window.dispatchEvent(new Event('game-started'));
    };
    reportBoot();
  } catch (error) {
    show(error.message || 'Could not start the game. Reload and try again.');
    choose.disabled = false;
  }
};
