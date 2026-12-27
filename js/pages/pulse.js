(function (I) {
  const { tuning } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();

  const MIN = Math.log2(0.5), MAX = Math.log2(1000); // log2 of beats per second
  const SLOW = 1, FAST = 440;                        // where the automatic sweeps end
  const COLORS = ['#44ffff', '#44ff44', '#ffff44', '#ff8866'];
  const PATTERNS = {
    '1': 'Single pulse',
    '1:2': '1 : 2 (octave)',
    '2:3': '2 : 3 (perfect fifth)',
    '3:4': '3 : 4 (perfect fourth)',
    '4:5': '4 : 5 (major third)',
    '5:6': '5 : 6 (minor third)',
    '4:5:6': '4 : 5 : 6 (major triad)',
    '4:5:6:7': '4 : 5 : 6 : 7 (harmonic 7th chord)',
    '15:16': '15 : 16 (semitone)',
  };

  // Runs on the audio thread. Each beat drops the same short sound into the output; nothing
  // about the sound is retuned as the tempo rises, the pitch is purely the beats fusing.
  function pulseProcessor() {
    registerProcessor('pulse-train', class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.ring = new Float32Array(65536);
        this.pos = 0;
        this.playing = false;
        this.ratios = [1];
        this.bodies = [];
        this.target = this.log = 0;
        this.blocks = 0;
        this.click = this.table(0.006, t => Math.min(1, t / 0.0001) * Math.exp(-t / 0.0004));
        this.port.onmessage = ({ data }) => {
          if (data.play) { this.cycle = -1e-9; this.log = this.target; }
          if ('play' in data) this.playing = data.play;
          if ('log' in data) this.target = data.log;
          if (data.ratios) { this.ratios = data.ratios; this.cycle = -1e-9; }
          if (data.bodies) this.bodies = data.bodies;
          if (data.play) this.log = this.target;
        };
      }
      table(seconds, fn) {
        return Float32Array.from({ length: Math.ceil(seconds * sampleRate) }, (_, i) => fn(i / sampleRate));
      }
      add(table, late, gain) { // late: how many samples ago (0..1) the beat really fell
        if (!table || gain < 0.002) return;
        for (let j = 0; j < table.length - 1; j++) {
          this.ring[(this.pos + j) & 65535] += gain * (table[j] + late * (table[j + 1] - table[j]));
        }
      }
      process(_, [out]) {
        const ch = out[0];
        const k = 1 - Math.exp(-1 / (0.04 * sampleRate));
        for (let n = 0; n < ch.length; n++) {
          if (this.playing) {
            this.log += (this.target - this.log) * k;
            const rate = Math.pow(2, this.log);
            const step = rate / this.ratios[0] / sampleRate;
            const before = this.cycle;
            this.cycle += step;
            for (let i = 0; i < this.ratios.length; i++) {
              const r = this.ratios[i], now = this.cycle * r, beat = Math.floor(now);
              if (beat <= Math.floor(before * r)) continue;
              const late = (now - beat) / (step * r);
              const own = rate * r / this.ratios[0];
              const gain = 0.8 / Math.sqrt(this.ratios.length * (1 + own / 400));
              this.add(this.click, late, gain);
              // Like real playing, faster notes get shorter: only the attack is left.
              this.add(this.bodies[i], late, gain * 0.6 / (1 + Math.pow(own / 20, 2)));
            }
          }
          ch[n] = this.ring[this.pos];
          this.ring[this.pos] = 0;
          this.pos = (this.pos + 1) & 65535;
        }
        if (this.playing && this.blocks++ % 3 === 0) this.port.postMessage([currentTime, this.cycle]);
        return true;
      }
    });
  }

  // The ringing part of a slow beat, pitched per layer so rhythms can be told apart.
  // Built here rather than on the audio thread, so dragging the pitch slider can't cause dropouts.
  const DECAY = { block: 0.014, note: 0.09 }; // seconds; a click has no ringing part
  function makeBodies() {
    const tau = DECAY[$('sound').value];
    if (!tau) return [];
    const rate = engine.ctx.sampleRate;
    const rs = ratios();
    return rs.map(r => {
      const w = 2 * Math.PI * tuning.midiToFreq(+$('beatPitch').value) * r / rs[0];
      return Float32Array.from({ length: Math.ceil(tau * 6 * rate) }, (_, i) => {
        const t = i / rate;
        return Math.min(1, t / 0.001) * Math.exp(-t / tau) *
          (Math.sin(w * t) + 0.4 * Math.sin(2 * w * t) + 0.15 * Math.sin(3 * w * t));
      });
    });
  }

  let nodePromise = null;
  function getNode() {
    // Loaded from a data URL (blobs are refused on file://) so the page also works when opened straight from disk.
    return nodePromise = nodePromise || (async () => {
      const url = 'data:text/javascript,' + encodeURIComponent(`(${pulseProcessor})()`);
      await engine.ctx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(engine.ctx, 'pulse-train', { numberOfInputs: 0 });
      const highpass = engine.ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 20;
      node.connect(highpass).connect(engine.bus);
      node.port.onmessage = ({ data }) => { if (playing) history.push(data); };
      return node;
    })();
  }
  let node = null;
  const send = msg => { if (node) node.port.postMessage(msg); };

  // --- State ---
  let logRate = Math.log2(1.5);
  let playing = false;
  let sweep = 0;     // +1 speeding up, -1 slowing down
  let history = [];  // [audio time, cycles so far], reported by the audio thread
  const ratios = () => $('pattern').value.split(':').map(Number);

  function setRate(log) {
    logRate = Math.min(MAX, Math.max(MIN, log));
    const rate = Math.pow(2, logRate);
    $('rate').value = logRate;
    $('bpm').textContent = Math.round(rate * 60).toLocaleString('en-US');
    $('hz').textContent = rate < 10 ? rate.toFixed(2) : rate.toFixed(1);
    const rs = ratios();
    $('note').textContent = rate < 20 ? '–' : rs.map(r => {
      const { name, cents } = tuning.nearestNote(rate * r / rs[0]);
      const c = Math.round(cents);
      return name + (c ? ` ${c > 0 ? '+' : '−'}${Math.abs(c)}¢` : '');
    }).join('   ');
    send({ log: logRate });
  }

  async function setPlaying(on) {
    if (on) {
      engine.resume();
      try { node = await getNode(); } catch (err) {
        nodePromise = null;
        $('error').hidden = false;
        console.error(err);
        return;
      }
      history = [];
      send({ ratios: ratios(), bodies: makeBodies(), log: logRate });
    } else setSweep(0);
    playing = on;
    send({ play: on });
    $('play').textContent = on ? 'Stop' : 'Play';
  }

  function setSweep(direction) {
    sweep = direction;
    $('faster').textContent = direction > 0 ? 'Hold here' : 'Speed up';
    $('slower').textContent = direction < 0 ? 'Hold here' : 'Slow down';
  }
  async function toggleSweep(direction) {
    if (sweep === direction) { setSweep(0); return; }
    if (!playing) await setPlaying(true);
    if (playing) setSweep(direction);
  }

  // --- Controls ---
  for (const [id, label] of Object.entries(PATTERNS)) $('pattern').add(new Option(label, id));
  $('play').addEventListener('click', () => setPlaying(!playing));
  I.spaceToggles($('play'));
  $('faster').addEventListener('click', () => toggleSweep(1));
  $('slower').addEventListener('click', () => toggleSweep(-1));
  $('rate').addEventListener('input', e => { setSweep(0); setRate(+e.target.value); });
  $('halve').addEventListener('click', () => { setSweep(0); setRate(logRate - 1); });
  $('double').addEventListener('click', () => { setSweep(0); setRate(logRate + 1); });
  $('pattern').addEventListener('change', () => { history = []; send({ ratios: ratios(), bodies: makeBodies() }); setRate(logRate); });

  // Pitch of the beat sound itself, as a MIDI note number, remembered for each sound.
  const beatPitch = { block: 77, note: 60 };
  function showBeatPitch() {
    const midi = beatPitch[$('sound').value];
    $('beatPitch').disabled = !midi;
    if (midi) $('beatPitch').value = midi;
    $('beatPitchName').textContent = midi ? tuning.nearestNote(tuning.midiToFreq(midi)).name : 'none';
  }
  $('sound').addEventListener('change', () => { showBeatPitch(); send({ bodies: makeBodies() }); });
  $('beatPitch').addEventListener('input', e => {
    beatPitch[$('sound').value] = +e.target.value;
    showBeatPitch();
    send({ bodies: makeBodies() });
  });
  showBeatPitch();
  $('volume').addEventListener('input', e => { engine.volume = +e.target.value; });

  for (const [rate, label] of [[1, '60 BPM'], [20, '20 per sec'], [65.41, 'C2'], [130.81, 'C3'], [261.63, 'C4'], [440, 'A4']]) {
    const tick = document.createElement('button');
    tick.className = 'tick';
    tick.textContent = label;
    tick.style.setProperty('--p', (Math.log2(rate) - MIN) / (MAX - MIN));
    tick.addEventListener('click', () => { setSweep(0); setRate(Math.log2(rate)); });
    $('ticks').appendChild(tick);
  }

  // --- Animation: the last two seconds of beats, one row per rhythm ---
  const canvas = $('beatCanvas');
  const g = canvas.getContext('2d');
  const WINDOW = 2;
  let lastFrame = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (sweep) {
      const end = Math.log2(sweep > 0 ? FAST : SLOW);
      const next = logRate + sweep * dt * Math.log2(FAST / SLOW) / +$('duration').value;
      const done = sweep > 0 ? next >= end : next <= end;
      if (done) setSweep(0);
      setRate(done ? end : next);
    }

    const w = canvas.width = canvas.clientWidth;
    const h = canvas.height = canvas.clientHeight;
    if (history.length < 2) return;
    const end = history[history.length - 1][0];
    while (history.length > 2 && history[1][0] < end - WINDOW) history.shift();
    const rs = ratios();
    const rowHeight = h / rs.length;
    let seg = 0, prev = null;
    for (let x = 0; x <= w; x++) {
      const t = end - WINDOW + WINDOW * x / w;
      if (t < history[0][0]) continue;
      while (seg < history.length - 2 && history[seg + 1][0] < t) seg++;
      const [t0, c0] = history[seg], [t1, c1] = history[seg + 1];
      const cycle = c0 + (c1 - c0) * (t - t0) / (t1 - t0);
      rs.forEach((r, i) => {
        if (prev !== null && Math.floor(cycle * r) === Math.floor(prev * r)) return;
        g.fillStyle = COLORS[i];
        g.fillRect(x - 1, i * rowHeight + rowHeight * 0.15, 2, rowHeight * 0.7);
      });
      prev = cycle;
    }
  }
  setRate(logRate);
  requestAnimationFrame(frame);
})(window.Intonation);
