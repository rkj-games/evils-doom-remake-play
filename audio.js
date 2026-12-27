function createWebAudio() {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  const buffers = new Map();
  const decoding = new Map();
  const MAX_MUSIC_BUFFERS = 3;
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let vols = { master: 0.85, music: 0.65, sfx: 0.85 };
  let wantMusic = null; // { key, loop, force }
  let activeMusic = null; // { key, source }
  let unlockAttached = false;

  function ensureContext() {
    if (ctx || !AudioCtx) return ctx;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyGains();
    return ctx;
  }

  function applyGains() {
    if (!ctx) return;
    masterGain.gain.value = vols.master;
    musicGain.gain.value = vols.music;
    sfxGain.gain.value = vols.sfx;
  }

  function isMusicKey(key) {
    return Boolean(key) && !String(key).startsWith('audio/sfx/');
  }

  function evictOldMusicBuffers(keepKey) {
    let musicCount = 0;
    const evictable = [];
    for (const k of buffers.keys()) {
      if (!isMusicKey(k)) continue;
      musicCount += 1;
      if (k !== keepKey && !(activeMusic && activeMusic.key === k) && !(wantMusic && wantMusic.key === k)) {
        evictable.push(k);
      }
    }
    for (const k of evictable) {
      if (musicCount <= MAX_MUSIC_BUFFERS) break;
      buffers.delete(k);
      musicCount -= 1;
    }
  }

  function stopActiveMusic() {
    if (activeMusic && activeMusic.source) {
      try { activeMusic.source.onended = null; activeMusic.source.stop(); } catch {}
      try { activeMusic.source.disconnect(); } catch {}
    }
    activeMusic = null;
  }

  function startMusicNow(key, loop, force = false) {
    if (!ctx || ctx.state !== 'running') return;
    if (!wantMusic || wantMusic.key !== key) return;
    const buf = buffers.get(key);
    if (!buf) return;
    if (!force && activeMusic && activeMusic.key === key && activeMusic.source) return;
    wantMusic.force = false;
    stopActiveMusic();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = Boolean(loop);
    src.connect(musicGain);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      if (activeMusic && activeMusic.source === src) activeMusic = null;
    };
    src.start(0);
    activeMusic = { key, source: src };
  }

  function decodeBase64(key, b64) {
    if (buffers.has(key)) return Promise.resolve(buffers.get(key));
    if (decoding.has(key)) return decoding.get(key);
    const c = ensureContext();
    if (!c || !b64) return Promise.resolve(null);
    const p = Promise.resolve()
      .then(() => {
        const bin = atob(b64);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return c.decodeAudioData(u8.buffer);
      })
      .then((decoded) => {
        buffers.set(key, decoded);
        if (isMusicKey(key)) evictOldMusicBuffers(key);
        decoding.delete(key);
        return decoded;
      })
      .catch((err) => {
        console.warn('[edWebAudio] decode failed for', key, err);
        decoding.delete(key);
        if (wantMusic && wantMusic.key === key) {
          stopActiveMusic();
        }
        return null;
      });
    decoding.set(key, p);
    return p;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().then(() => {
        if (wantMusic) startMusicNow(wantMusic.key, wantMusic.loop, wantMusic.force);
      }).catch(() => {});
    } else if (c.state === 'running' && wantMusic) {
      startMusicNow(wantMusic.key, wantMusic.loop, wantMusic.force);
    }
  }

  function attachGestureListeners() {
    if (unlockAttached || typeof globalThis.addEventListener !== 'function') return;
    unlockAttached = true;
    const opts = { capture: true, passive: true };
    for (const ev of ['pointerdown', 'mousedown', 'keydown', 'touchstart']) {
      globalThis.addEventListener(ev, unlock, opts);
    }
  }
  attachGestureListeners();

  return {
    hasBuffer(key) {
      return buffers.has(key);
    },
    setVolumes(master, music, sfx) {
      const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
      vols = { master: clamp01(master), music: clamp01(music), sfx: clamp01(sfx) };
      applyGains();
    },
    stopMusic() {
      wantMusic = null;
      stopActiveMusic();
    },
    playMusic(key, b64, loop = true, force = false) {
      if (!key) return;
      ensureContext();
      wantMusic = { key, loop: Boolean(loop), force: Boolean(force) };
      if (buffers.has(key)) {
        const cached = buffers.get(key);
        buffers.delete(key);
        buffers.set(key, cached);
        if (ctx && ctx.state === 'running') {
          startMusicNow(key, wantMusic.loop, wantMusic.force);
        } else {
          unlock();
        }
        return;
      }
      if (!b64) {
        stopActiveMusic();
        return;
      }
      decodeBase64(key, b64).then((decoded) => {
        if (decoded && wantMusic && wantMusic.key === key) {
          if (ctx && ctx.state === 'running') {
            startMusicNow(key, wantMusic.loop, wantMusic.force);
          } else {
            unlock();
          }
        }
      });
    },
    playSfx(key, b64, gain = 1.0) {
      if (!key) return;
      const g = Math.max(0, Math.min(1, Number(gain) || 0));
      if (g <= 0) return;
      const c = ensureContext();
      if (!c || c.state !== 'running') return;
      const trigger = (buf) => {
        if (!buf || !c || c.state !== 'running') return;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = false;
        const vNode = c.createGain();
        vNode.gain.value = g;
        src.connect(vNode);
        vNode.connect(sfxGain);
        src.onended = () => {
          try { src.disconnect(); } catch {}
          try { vNode.disconnect(); } catch {}
        };
        src.start(0);
      };
      if (buffers.has(key)) {
        trigger(buffers.get(key));
      } else if (b64) {
        decodeBase64(key, b64).then((decoded) => { if (decoded) trigger(decoded); });
      }
    },
    prewarmSfx(key, b64) {
      if (!key || !b64 || buffers.has(key) || decoding.has(key)) return;
      const c = ensureContext();
      if (!c) return;
      decodeBase64(key, b64);
    },
    status() {
      return {
        state: ctx ? ctx.state : 'uninitialized',
        currentMusic: wantMusic ? wantMusic.key : '',
        activeMusic: activeMusic ? activeMusic.key : '',
        musicPlaying: Boolean(activeMusic && activeMusic.source && ctx && ctx.state === 'running'),
        bufferCount: buffers.size,
        ...vols,
      };
    },
  };
}
globalThis.__edWebAudio = globalThis.__edWebAudio || createWebAudio();
