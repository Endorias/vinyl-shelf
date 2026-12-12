// The sound of a record being pushed back and forth by hand.
// An Apple preview is scratched with its own audio. A web page can't read Spotify's
// audio, so for those songs a made-up "ahh", the DJ's old favourite, stands in.

const scratchSound = (() => {
  const own = new URL(document.currentScript.src); // the worklet sits beside it, same ?v=
  let context = null;
  let player = null; // promise of the node that plays (see scratch-worklet.js)
  let volume = null;
  let node = null;
  let recording = { url: "", audio: null }; // the last preview that was read
  let madeUp = null;
  let turn = 0; // goes up on every scratch, so late loads are ignored

  function read(url) {
    if (recording.url !== url) {
      recording = {
        url,
        audio: fetch(url, { cache: "no-store" })
          .then((response) => response.arrayBuffer())
          .then((data) => context.decodeAudioData(data))
          .catch(() => null), // the made-up sound will do
      };
    }
    return recording.audio;
  }

  // A short sung "ah", four times over, with a little surface noise.
  function ahh() {
    const rate = context.sampleRate;
    const samples = new Float32Array(rate * 1.6);
    const near = (hz, peak, width) => Math.exp(-(((hz - peak) / width) ** 2));
    const overtones = Array.from({ length: 24 }, (_, i) => {
      const hz = 150 * (i + 1);
      const strength = near(hz, 750, 250) + 0.7 * near(hz, 1200, 250) + 0.3 * near(hz, 2600, 400);
      return [hz, strength + 0.05 / (i + 1)];
    });
    for (let i = 0; i < samples.length; i += 1) {
      const time = i / rate;
      const into = (time % 0.4) / 0.4;
      const swell = Math.min(into * 25, 1) * (1 - 0.8 * into);
      let value = 0;
      for (const [hz, strength] of overtones) value += strength * Math.sin(2 * Math.PI * hz * time);
      samples[i] = value * swell * 0.22 + (Math.random() - 0.5) * 0.04;
    }
    return samples;
  }

  return {
    // Call from a press on the record.
    ready(trackId) {
      if (!window.AudioWorkletNode) return;
      context ??= new AudioContext();
      context.resume();
      player ??= context.audioWorklet.addModule(new URL(`scratch-worklet.js${own.search}`, own).href).then(() => {
        node = new AudioWorkletNode(context, "scratch", { outputChannelCount: [1] });
        volume = context.createGain();
        node.connect(volume).connect(context.destination);
        return node;
      }).catch(() => (player = null));
      if (isClip(trackId)) read(trackId);
    },

    async begin(trackId, position, duration) {
      const mine = ++turn;
      await player;
      const audio = isClip(trackId) ? await read(trackId) : null;
      if (mine !== turn || !node) return; // already let go
      const samples = audio ? audio.getChannelData(0).slice() : (madeUp ??= ahh()).slice();
      const at = audio && duration ? (position / duration) * samples.length : 0;
      volume.gain.value = savedVolume();
      node.port.postMessage({ samples, at, loop: !audio }, [samples.buffer]);
    },

    // The record moved by this many seconds of playing time; less than zero is backwards.
    move(seconds) {
      node?.port.postMessage({ move: seconds * context.sampleRate });
    },

    end() {
      turn += 1;
      node?.port.postMessage({ stop: true });
    },
  };
})();
