/* Barnocraft-asm stores mono PCM at 22050 Hz. Decode only the variants we play. */
(() => {
  const { B, clips } = BC;
  const materials = {
    dirt: [B.GRASS, B.FARMLAND, B.HELL_SOIL],
    leaves: [B.LEAVES, B.HELL_LEAVES, B.CROP_0, B.CROP_1, B.CROP_2, B.CROP_3],
    wood: [B.WORKBENCH,B.BOOKSHELF,B.PLANKS, B.LOG, B.HELL_LOG, B.TORCH, B.STAIRS, B.CHEST, B.DOOR, B.DOOR_TOP],
    wool: [B.BED, B.BED_HEAD], sand: [B.SAND,B.GRAVEL], glass: [B.GLASS, B.LANTERN], water: [B.WATER]
  };
  const material = [];
  for (const [name, blocks] of Object.entries(materials)) for (const block of blocks) material[block] = name;
  let context, voices = 0;
  const buffers = new Map();
  BC.suspendAudio = paused => {
    if (context) (paused ? context.suspend() : context.resume()).catch(() => {});
  };
  function unlock() {
    if (BC.yandex?.paused) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      context ||= new Audio();
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch (error) { console.warn(error); }
  }
  for (const type of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(type, unlock, true);
  function play(event, volume = .55) {
    const variants = clips[event];
    if (BC.yandex?.paused || !variants || !context || context.state !== 'running' || voices >= 12 || document.hidden) return;
    const index = Math.floor(Math.random() * variants.length), key = event + index;
    if (!buffers.has(key)) {
      const bytes = atob(variants[index]);
      const buffer = context.createBuffer(1, bytes.length / 2, 22050);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        const word = bytes.charCodeAt(2*i) | (bytes.charCodeAt(2*i+1) << 8);
        samples[i] = (word << 16 >> 16) / 32768;
      }
      buffers.set(key, buffer);
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffers.get(key);
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    source.onended = () => { voices--; gain.disconnect(); };
    source.start(); voices++;
  }
  BC.sound = play;
  BC.blockSound = (action, block, volume) => play(action + '_' + (material[block] || 'stone'), volume);
})();
