// Idealised waveform display: every harmonic is drawn as if its peaks lined up at the left edge.
window.Intonation = window.Intonation || {};
(function (I) {
  const FOUR_CYCLES_OF_C3 = 4 / 130.815;

  const shapes = {
    sine: p => Math.cos(2 * Math.PI * p),
    square: p => (Math.cos(2 * Math.PI * p) >= 0 ? 1 : -1),
    triangle: p => (2 / Math.PI) * Math.asin(Math.cos(2 * Math.PI * p)),
    sawtooth: p => 1 - 2 * (p % 1),
  };

  // getVoices() returns the sounding voices; getVolume() the master volume;
  // getSeconds() the time span shown.
  function createWaveform(canvas, getVoices, getVolume, getSeconds = () => FOUR_CYCLES_OF_C3) {
    const g = canvas.getContext('2d');
    let running = false;
    let last = '';

    function trace(ys, scale, colour, width) {
      g.beginPath();
      g.lineWidth = width;
      g.strokeStyle = colour;
      ys.forEach((y, x) => g.lineTo(x, canvas.height / 2 - y * scale));
      g.stroke();
    }

    function draw() {
      if (!running) return;
      requestAnimationFrame(draw);
      const voices = [...getVoices()];
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const key = JSON.stringify([w, h, getVolume(), getSeconds(), voices.map(v => [v.frequency, v.level, v.shape, v.amps])]);
      if (key === last) return;
      last = key;
      canvas.width = w; // also clears
      canvas.height = h;
      if (!voices.length) return;

      const sum = new Float64Array(w);
      const each = voices.map(v => {
        const ys = new Float64Array(w);
        const fn = shapes[v.shape];
        const norm = v.level / Math.max(1, Math.sqrt(v.amps.reduce((s, a) => s + a * a, 0)));
        v.amps.forEach((amp, i) => {
          if (amp < 0.005) return;
          const cyclesPerPixel = v.frequency * (i + 1) * getSeconds() / w;
          for (let x = 0; x < w; x++) ys[x] += norm * amp * fn(x * cyclesPerPixel);
        });
        for (let x = 0; x < w; x++) sum[x] += ys[x];
        return ys;
      });
      const peak = sum.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
      const scale = Math.min(80 * getVolume(), 0.47 * h / (peak || 1));
      each.forEach(ys => trace(ys, scale, 'rgba(68, 255, 255, 0.33)', 1));
      trace(sum, scale, '#44ff44', 1.5);
    }

    return {
      start() { if (!running) { running = true; last = ''; draw(); } },
      stop() { running = false; },
    };
  }

  I.createWaveform = createWaveform;
})(window.Intonation);
