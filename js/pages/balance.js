(function (I) {
  const { tuning, timbres } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();

  const THIRD = 1, FIFTH = 2, SEVENTH = 3; // positions in a chord; the root is always at 0 dB
  const CHORDS = {
    major: { label: 'Major triad', notes: [0, 4, 7] },
    minor: { label: 'Minor triad', notes: [0, 3, 7] },
    dom7: { label: 'Dominant 7th', notes: [0, 4, 7, 10] },
    maj7: { label: 'Major 7th', notes: [0, 4, 7, 11] },
    min7: { label: 'Minor 7th', notes: [0, 3, 7, 10] },
  };
  const SILENT = -36, LOUDEST = 6; // ends of each scale, in dB; the bottom means off
  const gain = db => (db <= SILENT ? 0 : Math.pow(10, db / 20));

  // Two independent balances to flip between.
  const slots = { A: [0, 0, 0, 0], B: [0, 0, 0, 0] };
  let slot = 'A';
  let voices = null;

  const notes = () => CHORDS[$('chord').value].notes;
  function frequency(i) {
    const drop = i === 0 && $('voicing').value === 'open' ? -12 : 0;
    return tuning.freq(notes()[i] + drop, $('temperament').value);
  }

  const label = db => (db <= SILENT ? 'off' : (db > 0 ? '+' : '') + db.toFixed(1) + ' dB');
  const clamp = db => Math.min(LOUDEST, Math.max(SILENT, Math.round(db * 2) / 2));
  const position = db => (db - SILENT) / (LOUDEST - SILENT); // 0 to 1 along an axis

  // --- The square: fifth across, third up ---
  const pad = $('pad');
  function setPoint(fifth, third) {
    slots[slot][FIFTH] = clamp(fifth);
    slots[slot][THIRD] = clamp(third);
    refresh();
  }
  function followPointer(e) {
    const r = pad.getBoundingClientRect();
    const range = LOUDEST - SILENT;
    setPoint(SILENT + range * (e.clientX - r.left) / r.width, SILENT + range * (r.bottom - e.clientY) / r.height);
  }
  pad.addEventListener('pointerdown', e => {
    if (e.button) return;
    pad.setPointerCapture(e.pointerId);
    followPointer(e);
  });
  pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) followPointer(e); });
  pad.addEventListener('keydown', e => {
    const move = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowDown: [0, -0.5], ArrowUp: [0, 0.5] }[e.key];
    if (!move) return;
    e.preventDefault();
    setPoint(slots[slot][FIFTH] + move[0], slots[slot][THIRD] + move[1]);
  });
  pad.style.setProperty('--zero', position(0));

  $('seventh').addEventListener('input', e => { slots[slot][SEVENTH] = +e.target.value; refresh(); });

  function refresh() {
    const levels = slots[slot];
    $('thirdLevel').textContent = label(levels[THIRD]);
    $('fifthLevel').textContent = label(levels[FIFTH]);
    $('seventhLevel').textContent = label(levels[SEVENTH]);
    $('seventh').value = levels[SEVENTH];
    $('seventhRow').hidden = notes().length <= SEVENTH;
    if (voices) voices.forEach((v, i) => v.setLevel(gain(levels[i])));
    for (const s of ['A', 'B']) {
      const dot = $('dot' + s);
      dot.style.setProperty('--x', position(slots[s][FIFTH]));
      dot.style.setProperty('--y', position(slots[s][THIRD]));
      dot.classList.toggle('active', s === slot);
      $('slot' + s).setAttribute('aria-pressed', s === slot);
    }
  }

  function play() {
    const timbre = timbres.all[$('timbre').value];
    voices = notes().map((_, i) => engine.play(frequency(i), { timbre, level: gain(slots[slot][i]) }));
    $('play').textContent = 'Stop Chord';
  }
  function stop() {
    voices.forEach(v => v.stop());
    voices = null;
    $('play').textContent = 'Play Chord';
  }
  function restart() { if (voices) { stop(); play(); } refresh(); }
  function setLevels(levels) { slots[slot] = levels; refresh(); }

  for (const [id, c] of Object.entries(CHORDS)) $('chord').add(new Option(c.label, id));
  for (const [id, t] of Object.entries(tuning.temperaments)) $('temperament').add(new Option(t.label, id));
  $('temperament').value = 'just';
  timbres.fillSelect($('timbre'), { selected: 'horn', sustainedOnly: true });
  const describe = () => timbres.showDescription($('about'), timbres.all[$('timbre').value]);
  $('timbre').addEventListener('change', describe);
  describe();

  $('play').addEventListener('click', () => (voices ? stop() : play()));
  I.spaceToggles($('play'));
  for (const id of ['chord', 'timbre', 'voicing']) $(id).addEventListener('change', restart);
  $('temperament').addEventListener('change', () => {
    if (voices) voices.forEach((v, i) => v.setFrequency(frequency(i)));
  });
  $('volume').addEventListener('input', e => { engine.volume = +e.target.value; });
  $('slotA').addEventListener('click', () => { slot = 'A'; refresh(); });
  $('slotB').addEventListener('click', () => { slot = 'B'; refresh(); });
  $('even').addEventListener('click', () => setLevels([0, 0, 0, 0]));
  $('pyramid').addEventListener('click', () => setLevels([0, -8, -3, -10]));
  $('scramble').addEventListener('click', () => setLevels([0, ...[1, 2, 3].map(() => clamp(Math.random() * 24 - 18))]));

  I.createWaveform($('waveformCanvas'), () => (voices || []).filter(v => v.level > 0), () => engine.volume).start();
  refresh();
})(window.Intonation);
