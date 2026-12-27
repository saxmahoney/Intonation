// Sound engine: an Engine owns the output chain, a Voice is one sounding note.
window.Intonation = window.Intonation || {};
(function (I) {
  const GLIDE = 0.02;      // time constant (s) for pitch and level changes; removes zipper noise
  const RELEASE = 0.07;
  const EDITABLE = 8;      // harmonics that always exist, so sliders can raise them from zero

  function noiseBuffer(ctx, seconds, shape) {
    const buf = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
    shape(buf.getChannelData(0), ctx.sampleRate);
    return buf;
  }

  // Slow random curve that loops seamlessly, roughly within +-1.
  function wobble(data) {
    const waves = Array.from({ length: 12 }, (_, i) => [i * 2 + 3, Math.random() * 2 * Math.PI]);
    for (let n = 0; n < data.length; n++) {
      const x = 2 * Math.PI * n / data.length;
      let y = 0;
      for (const [k, phase] of waves) y += Math.sin(k * x + phase);
      data[n] = y / 4;
    }
  }

  class Engine {
    constructor(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
      this.ctx = ctx;
      this.vibrato = 0; // cents either side
      this.bus = ctx.createGain();
      this.bus.gain.value = 0.25;
      // Safety net only: normal playing stays below the threshold and passes through unchanged.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      this.bus.connect(limiter).connect(ctx.destination);

      this.white = noiseBuffer(ctx, 2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
      this.slow = noiseBuffer(ctx, 6, wobble);
      this.room = ctx.createConvolver();
      this.room.buffer = noiseBuffer(ctx, 1.6, (d, rate) => {
        let low = 0;
        for (let i = 0; i < d.length; i++) {
          low += 0.35 * (Math.random() * 2 - 1 - low);
          d[i] = low * Math.exp(-i / rate / 0.28);
        }
      });
      this.room.connect(this.bus);
    }

    resume() { if (this.ctx.state === 'suspended') this.ctx.resume(); }
    get volume() { return this._volume === undefined ? 0.25 : this._volume; }
    set volume(v) {
      this._volume = v;
      this.bus.gain.setTargetAtTime(v, this.ctx.currentTime, GLIDE);
    }

    play(frequency, options) {
      this.resume();
      return new Voice(this, frequency, options);
    }

    loop(buffer, when) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start(when, Math.random() * buffer.duration);
      return src;
    }
  }

  // Scale that keeps one note's waveform within +-1, so bright sounds don't overload.
  function headroom(amps) {
    let peak = 0;
    for (let n = 0; n < 256; n++) {
      let y = 0;
      for (let i = 0; i < amps.length; i++) y += amps[i] * Math.sin(2 * Math.PI * (i + 1) * n / 512);
      peak = Math.max(peak, Math.abs(y));
    }
    return 1 / Math.max(1, peak);
  }

  class Voice {
    constructor(engine, frequency, { timbre, shape = 'sine', level = 1, scale }) {
      const ctx = engine.ctx;
      const t = ctx.currentTime;
      this.ctx = ctx;
      this.startFreq = this.frequency = frequency;
      this.shape = shape;
      this.level = level;
      this.amps = I.timbres.partialAmps(timbre, frequency);
      this.scale = scale; // optional fixed loudness scale, so changing one harmonic leaves the rest alone
      this.sources = [];

      this.out = ctx.createGain();     // level (and normalisation)
      this.out.gain.value = this.outputGain();
      this.release = ctx.createGain(); // note-off fade
      this.out.connect(this.release).connect(engine.bus);
      this.send = ctx.createGain();
      this.send.gain.value = timbre.room || 0;
      this.release.connect(this.send).connect(engine.room);

      // One control signal, in cents, moves every harmonic together: a slide is a true
      // glide of a single note, and the harmonics stay locked in exact integer ratios.
      this.pitch = ctx.createConstantSource();
      this.pitch.offset.value = 0;
      this.pitch.start(t);
      this.sources.push(this.pitch);

      if (engine.vibrato > 0) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 5 + Math.random() * 0.8;
        depth.gain.setValueAtTime(0, t + 0.2);
        depth.gain.linearRampToValueAtTime(engine.vibrato, t + 0.7);
        lfo.connect(depth).connect(this.pitch.offset);
        lfo.start(t);
        this.sources.push(lfo);
      }

      // Harmonics are spread over three groups that waver independently.
      const groups = [0, 1, 2].map(() => {
        const g = ctx.createGain();
        g.connect(this.out);
        if (timbre.flicker) {
          const src = engine.loop(engine.slow, t);
          const depth = ctx.createGain();
          depth.gain.value = timbre.flicker;
          src.connect(depth).connect(g.gain);
          this.sources.push(src);
        }
        return g;
      });

      this.levels = this.amps.map((amp, i) => {
        const f = (i + 1) * frequency;
        if (f > ctx.sampleRate * 0.45 || (amp < 0.001 && i >= EDITABLE)) return null;
        const osc = ctx.createOscillator();
        osc.type = shape;
        osc.frequency.value = f;
        this.pitch.connect(osc.detune);
        const env = ctx.createGain();
        this.envelope(env.gain, timbre, i, t);
        const lvl = ctx.createGain();
        lvl.gain.value = amp;
        osc.connect(env).connect(lvl).connect(groups[i % 3]);
        osc.start(t);
        this.sources.push(osc);
        return lvl;
      });

      if (timbre.breath) {
        const src = engine.loop(engine.white, t);
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = Math.min(frequency * 3, 6000);
        band.Q.value = 0.7;
        const g = ctx.createGain();
        // A small puff at the start, then steady air.
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(timbre.breath * 2.5, t + 0.03);
        g.gain.setTargetAtTime(timbre.breath, t + 0.03, 0.06);
        src.connect(band).connect(g).connect(this.out);
        this.sources.push(src);
      }
    }

    outputGain() { return this.level * (this.scale || headroom(this.amps)); }

    envelope(param, timbre, i, t) {
      const attack = timbre.attack * (1 + timbre.bloom * i / 8);
      param.setValueAtTime(0, t);
      param.linearRampToValueAtTime(1, t + attack);
      if (timbre.decay) {
        // Upper harmonics and higher notes die sooner; a quick drop is followed by a long tail.
        const tau = timbre.decay * Math.sqrt(I.tuning.BASE_FREQ / this.startFreq) / (1 + timbre.damping * i);
        param.setTargetAtTime(0.3, t + attack, tau * 0.4);
        param.setTargetAtTime(0, t + attack + tau * 0.8, tau * 1.5);
      }
    }

    setFrequency(f) {
      this.frequency = f;
      this.pitch.offset.setTargetAtTime(I.tuning.ratioToCents(f / this.startFreq), this.ctx.currentTime, GLIDE);
    }

    setLevel(level) {
      this.level = level;
      this.out.gain.setTargetAtTime(this.outputGain(), this.ctx.currentTime, GLIDE);
    }

    setHarmonic(i, amp) {
      this.amps[i] = amp;
      if (this.levels[i]) this.levels[i].gain.setTargetAtTime(amp, this.ctx.currentTime, GLIDE);
      this.setLevel(this.level);
    }

    stop() {
      if (this.stopped) return;
      this.stopped = true;
      const t = this.ctx.currentTime;
      this.release.gain.setValueAtTime(1, t);
      this.release.gain.setTargetAtTime(0, t, RELEASE);
      this.sources[0].onended = () => {
        this.release.disconnect();
        this.send.disconnect();
      };
      this.sources.forEach(s => s.stop(t + RELEASE * 8));
    }
  }

  I.Engine = Engine;
  I.headroom = headroom;
})(window.Intonation);
