(function (I) {
  const { tuning, timbres } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();

  const LEVELS = [1, 1, 0.75, 0.6, 0.5, 0.4, 0.3, 0.25];
  const SCALE = I.headroom(LEVELS); // fixed, so removing 1f changes nothing else
  const STEPS = [
    { name: '1f to 8f', on: [1, 2, 3, 4, 5, 6, 7, 8], title: 'The complete note', text: 'Fundamental and overtones together. Hum the pitch you hear.' },
    { name: 'Remove 1f', on: [2, 3, 4, 5, 6, 7, 8], title: 'The fundamental is gone', text: 'The tone gets thinner. Has the pitch you were humming changed?' },
    { name: 'Remove 2f too', on: [3, 4, 5, 6, 7, 8], title: 'The octave is gone too', text: 'Nothing left is an octave of the pitch below 4f, yet the overtones still sit 1f apart.' },
    { name: 'Evens only', on: [2, 4, 6, 8], title: 'Only the even harmonics', text: 'Now the spacing really is 2f, and the pitch jumps up an octave.' },
    { name: '1f alone', on: [1], title: 'Only the fundamental', text: 'For comparison: the pitch you were filling in.' },
  ];
  // Semitones above the fundamental, and length in beats; null is a rest.
  const ODE = [[4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [4, 1.5], [2, 0.5], [2, 2],
    [4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [2, 1.5], [0, 0.5], [0, 2], [null, 1]];
  const BEAT = 420; // ms

  // --- State ---
  let step = 0;
  let on = new Set(STEPS[0].on);
  let voice = null, playing = false, timer = null, noise = null;
  const fundamental = () => +$('fundamental').value;
  const level = () => (noise ? 0.5 : 1); // quieter under noise, so the noise can really cover 1f
  const amps = () => LEVELS.map((a, i) => (on.has(i + 1) ? a : 0));

  // --- Sound ---
  function sound(f) {
    voice = engine.play(f, { timbre: { ...timbres.all.pure, harmonics: amps() }, scale: SCALE, level: level() });
    if (noise) noise.filters.forEach(n => n.frequency.setTargetAtTime(f * n.edge, engine.ctx.currentTime, 0.02));
  }
  function silence() { if (voice) voice.stop(); voice = null; }

  function playNote(i) {
    const [semitones, beats] = ODE[i];
    silence();
    if (semitones !== null) sound(fundamental() * tuning.temperaments.just.ratios[semitones]);
    timer = setTimeout(playNote, beats * BEAT, (i + 1) % ODE.length);
  }
  function setNoise(wanted) {
    if (noise) {
      const old = noise;
      noise = null;
      old.gain.gain.setTargetAtTime(0, engine.ctx.currentTime, 0.05);
      old.source.onended = () => old.gain.disconnect();
      old.source.stop(engine.ctx.currentTime + 0.4);
    }
    if (!wanted) return;
    // A band of noise around 1f; three lowpass filters keep it well clear of 2f.
    const { ctx } = engine;
    const source = engine.loop(engine.white, ctx.currentTime);
    const filters = [0.52, 0.71, 1.93].map(q => {
      const n = ctx.createBiquadFilter();
      n.type = 'lowpass';
      n.frequency.value = fundamental() * 1.1;
      n.Q.value = 20 * Math.log10(q); // Web Audio takes lowpass Q in dB
      n.edge = 1.1;
      return n;
    });
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.edge = 0.75;
    low.frequency.value = fundamental() * low.edge;
    filters.push(low);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(32 * SCALE * Math.sqrt(220 / fundamental()), ctx.currentTime, 0.05);
    [source, ...filters, gain, engine.bus].reduce((a, b) => a.connect(b));
    noise = { source, filters, gain };
  }

  function start() {
    playing = true;
    engine.resume();
    setNoise($('mask').checked);
    if ($('tune').value === 'ode') playNote(0);
    else sound(fundamental());
    $('play').textContent = 'Stop';
  }
  function stop() {
    playing = false;
    clearTimeout(timer);
    silence();
    setNoise(false);
    $('play').textContent = 'Play';
  }
  const restart = () => { if (playing) { stop(); start(); } refresh(); };

  // --- Display ---
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const pitch = f => `${Math.round(f)} Hz (${tuning.nearestNote(f).name})`;

  const bars = LEVELS.map((level, i) => {
    const bar = document.createElement('button');
    bar.className = 'bar';
    bar.innerHTML = `<span class="fill" style="height:calc((100% - 46px) * ${level})"></span><b>${i + 1}f</b><small></small>`;
    bar.addEventListener('click', () => {
      if (!on.delete(i + 1)) on.add(i + 1);
      step = STEPS.findIndex(s => s.on.length === on.size && s.on.every(n => on.has(n)));
      refresh();
    });
    $('bars').appendChild(bar);
    return bar;
  });
  const stepButtons = STEPS.map((s, i) => {
    const button = document.createElement('button');
    button.textContent = `${i + 1}. ${s.name}`;
    button.addEventListener('click', () => goTo(i));
    $('steps').appendChild(button);
    return button;
  });

  let lastStep = 0; // where Back and Next continue from after a custom selection
  function goTo(i) {
    step = Math.min(STEPS.length - 1, Math.max(0, i));
    on = new Set(STEPS[step].on);
    refresh();
  }
  const move = d => goTo(step < 0 ? lastStep : step + d);

  function refresh() {
    if (step >= 0) lastStep = step;
    if (voice) amps().forEach((a, i) => { if (voice.amps[i] !== a) voice.setHarmonic(i, a); });
    const f = fundamental();
    bars.forEach((bar, i) => {
      bar.setAttribute('aria-pressed', on.has(i + 1));
      bar.querySelector('small').textContent = f * (i + 1) + ' Hz';
    });
    stepButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === step));
    $('back').disabled = step === 0;
    $('next').disabled = step === STEPS.length - 1;
    $('stepTitle').textContent = step < 0 ? 'Your own selection' : STEPS[step].title;
    $('stepText').textContent = step < 0 ? 'What pitch do you hear?' : STEPS[step].text;
    const spacing = [...on].reduce(gcd, 0);
    $('lowest').textContent = on.size ? pitch(f * Math.min(...on)) : '–';
    $('repeats').textContent = on.size ? pitch(f * spacing) : '–';
    // Four periods of 1f are shown; the guide lines mark each repeat of the actual waveform.
    $('waveformCanvas').style.setProperty('--repeats', 4 * (spacing || 1));
  }

  // --- Controls ---
  $('play').addEventListener('click', () => (playing ? stop() : start()));
  I.spaceToggles($('play'));
  $('back').addEventListener('click', () => move(-1));
  $('next').addEventListener('click', () => move(1));
  window.addEventListener('keydown', e => {
    if (e.target.matches('select, input[type="range"]')) return;
    if (e.key === 'ArrowRight') move(1);
    if (e.key === 'ArrowLeft') move(-1);
  });
  // Hand the arrow keys back to the steps after choosing from a menu.
  for (const id of ['tune', 'fundamental']) $(id).addEventListener('change', e => { e.target.blur(); restart(); });
  $('mask').addEventListener('change', e => { 
    if (!playing) return;
    setNoise(e.target.checked);
    if (voice) voice.setLevel(level());
  });
  $('volume').addEventListener('input', e => { engine.volume = +e.target.value; });
  $('volume').addEventListener('change', e => e.target.blur());

  I.createWaveform($('waveformCanvas'), () => (voice && on.size ? [voice] : []), () => engine.volume,
    () => 4 / (voice ? voice.frequency : fundamental())).start();
  refresh();
})(window.Intonation);
