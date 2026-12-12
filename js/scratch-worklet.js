// Plays a stretch of sound at whatever speed the hand moves the record, forwards or
// backwards. Holding still is silent. Used by scratch.js; runs on the audio thread.

class Scratch extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = null;
    this.at = 0; // where the needle is in the samples
    this.target = 0; // where the hand has put it
    this.loop = false;
    this.port.onmessage = ({ data }) => {
      if (data.samples) Object.assign(this, { samples: data.samples, at: data.at, target: data.at, loop: data.loop });
      else if (data.stop) this.samples = null;
      else this.target += data.move;
    };
  }

  process(inputs, [[output]]) {
    const { samples } = this;
    if (!samples) return true;
    const length = samples.length;
    const ease = 1 / (0.04 * sampleRate); // smooths the steps between pointer movements
    for (let i = 0; i < output.length; i += 1) {
      const speed = (this.target - this.at) * ease;
      this.at += speed;
      let index = Math.floor(this.at);
      const part = this.at - index;
      if (this.loop) index = ((index % length) + length) % length;
      const here = samples[index] ?? 0;
      const next = samples[this.loop ? (index + 1) % length : index + 1] ?? here;
      output[i] = (here + (next - here) * part) * Math.min(Math.abs(speed) * 2, 1);
    }
    return true;
  }
}

registerProcessor("scratch", Scratch);
