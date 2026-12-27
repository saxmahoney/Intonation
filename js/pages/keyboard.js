(function (I) {
  const { tuning, timbres } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();

  // --- State ---
  const notes = new Map(); // note id -> { voice, holders }. Ids: key offset, or 'hz:440' for manual notes
  let timbre = timbres.all.pure;
  const temperament = () => $('temperament').value;
  const shape = () => ($('wave').disabled ? 'sine' : $('wave').value);

  // A note sounds while anything holds it, so overlapping chords can share notes.
  function press(id, frequency, holder) {
    const note = notes.get(id);
    if (note) { note.holders.add(holder); return; }
    notes.set(id, { voice: engine.play(frequency, { timbre, shape: shape() }), holders: new Set([holder]) });
    light(id, true);
  }
  function release(id, holder) {
    const note = notes.get(id);
    if (!note || !note.holders.delete(holder) || note.holders.size) return;
    note.voice.stop();
    notes.delete(id);
    light(id, false);
  }
  const pressKey = (offset, holder) => press(offset, tuning.freq(offset, temperament()), holder);
  function releaseAll() {
    for (const [id, { voice }] of notes) { voice.stop(); light(id, false); }
    notes.clear();
    held.clear();
    manual.length = 0;
    $('overlay').style.width = '0%';
  }
  function restartNotes() {
    for (const note of notes.values()) {
      const f = note.voice.frequency;
      note.voice.stop();
      note.voice = engine.play(f, { timbre, shape: shape() });
    }
  }

  // --- On-screen keyboard ---
  const LETTERS = ['z', 's', 'x', 'd', 'c', 'v', 'g', 'b', 'h', 'n', 'j', 'm', ','];
  const WHITE_WIDTH = 60;
  const keyEls = new Map();
  function light(id, on) { if (keyEls.has(id)) keyEls.get(id).classList.toggle('pressed', on); }

  let whites = 0;
  for (let offset = -12; offset <= 12; offset++) {
    const name = tuning.NOTE_NAMES[tuning.mod12(offset)];
    const black = name.includes('#');
    const el = document.createElement('div');
    el.className = 'key ' + (black ? 'black' : 'white');
    if (black) el.style.left = whites * WHITE_WIDTH - 20 + 'px';
    else whites++;
    const letter = offset >= 0 ? LETTERS[offset].toUpperCase() : '';
    el.innerHTML = `<div class="key-label"><small>${letter}</small><b>${name}</b></div>`;
    // Pointer capture means the note ends even if you let go somewhere else.
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      el.setPointerCapture(e.pointerId);
      pressKey(offset, 'pointer' + e.pointerId);
    });
    el.addEventListener('lostpointercapture', e => release(offset, 'pointer' + e.pointerId));
    keyEls.set(offset, el);
    $('keyboard').appendChild(el);
  }

  // --- Chorale: one computer key per chord; left = overlay position (%) on the image ---
  const CHORDS = {
    q: { notes: [-12, -5, 0, 4], left: 6 },
    w: { notes: [-8, -2, 0, 7], left: 16 },
    e: { notes: [-7, -3, 0, 5], left: 27 },
    r: { notes: [-10, -3, 2, 5], left: 38 },
    t: { notes: [-3, 0, 4, 9], left: 48 },
    y: { notes: [-6, -3, 3, 12], left: 59 },
    u: { notes: [-5, 2, 11], left: 69.5 },
    i: { notes: [-17, -5, 5, 11], left: 80 },
    o: { notes: [-12, -5, 4, 12], left: 89 },
  };

  const held = new Set();
  const notesFor = k => (CHORDS[k] ? CHORDS[k].notes : LETTERS.includes(k) ? [LETTERS.indexOf(k)] : null);
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input[type="text"]')) return;
    const k = e.key.toLowerCase();
    const offsets = notesFor(k);
    if (!offsets || held.has(k)) return;
    held.add(k);
    offsets.forEach(o => pressKey(o, k));
    if (CHORDS[k]) {
      $('overlay').style.left = CHORDS[k].left + '%';
      $('overlay').style.width = '9%';
    }
  });
  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (!held.delete(k)) return;
    notesFor(k).forEach(o => release(o, k));
    if (![...held].some(h => CHORDS[h])) $('overlay').style.width = '0%';
  });
  window.addEventListener('blur', releaseAll);

  // --- Manual frequency ---
  const manual = [];
  function startManual() {
    const f = parseFloat($('frequencyInput').value);
    if (!(f > 0 && f <= 20000)) return;
    const id = 'hz:' + f;
    if (manual.includes(id)) return;
    press(id, f, 'manual');
    manual.push(id);
  }
  $('frequencyStart').addEventListener('click', startManual);
  $('frequencyInput').addEventListener('keydown', e => { if (e.key === 'Enter') startManual(); });
  $('frequencyStop').addEventListener('click', () => { if (manual.length) release(manual.shift(), 'manual'); });

  // --- Sound settings; all apply to notes already sounding ---
  for (const [id, t] of Object.entries(tuning.temperaments)) $('temperament').add(new Option(t.label, id));
  timbres.fillSelect($('mixtureSelect'), { selected: 'pure', kind: 'mixture' });
  timbres.fillSelect($('instrumentSelect'), { selected: 'sax', kind: 'instrument' });
  const custom = new Option('Custom', 'custom');
  custom.disabled = true;
  $('mixtureSelect').add(custom);

  let mode = 'mixture';
  let mixture = timbres.all.pure; // remembered while an instrument is selected

  const sliders = [];
  for (let i = 0; i < 8; i++) {
    const row = document.createElement('label');
    row.className = 'slider-group';
    row.innerHTML = `${i + 1}f: <input type="range" min="0" max="1" step="0.01">`;
    const input = row.querySelector('input');
    input.addEventListener('input', () => {
      const harmonics = mixture.harmonics.slice();
      harmonics[i] = +input.value;
      timbre = mixture = { ...mixture, harmonics };
      $('mixtureSelect').value = 'custom';
      for (const { voice } of notes.values()) voice.setHarmonic(i, harmonics[i]);
    });
    sliders.push(input);
    $('overtones').appendChild(row);
  }

  // Mixtures: sliders are the whole sound. Instruments: sliders only show the overtone recipe.
  function updateSound() {
    const isMixture = mode === 'mixture';
    const instrument = timbres.all[$('instrumentSelect').value];
    const stripped = $('overtonesOnly').checked;
    timbre = isMixture ? mixture : stripped ? timbres.overtonesOnly(instrument) : instrument;

    $('modeMixture').setAttribute('aria-pressed', isMixture);
    $('modeInstrument').setAttribute('aria-pressed', !isMixture);
    $('mixtureSelect').hidden = !isMixture;
    $('instrumentSelect').hidden = $('instrumentInfo').hidden = isMixture;
    $('wave').disabled = !isMixture; // instruments are always built from sine waves
    sliders.forEach((s, i) => { s.value = timbre.harmonics[i] || 0; s.disabled = !isMixture; });
    timbres.showDescription($('about'), instrument);
    $('about').classList.toggle('off', stripped);
    restartNotes();
  }
  $('modeMixture').addEventListener('click', () => { mode = 'mixture'; updateSound(); });
  $('modeInstrument').addEventListener('click', () => { mode = 'instrument'; updateSound(); });
  $('mixtureSelect').addEventListener('change', e => { mixture = timbres.all[e.target.value]; updateSound(); });
  $('instrumentSelect').addEventListener('change', updateSound);
  $('overtonesOnly').addEventListener('change', updateSound);
  updateSound();

  $('wave').addEventListener('change', restartNotes);
  $('temperament').addEventListener('change', () => {
    for (const [id, { voice }] of notes) if (typeof id === 'number') voice.setFrequency(tuning.freq(id, temperament()));
  });
  $('gainSel').addEventListener('input', e => { engine.volume = +e.target.value; });
  $('vibrato').addEventListener('input', e => { engine.vibrato = +e.target.value; });
  // Give the letter keys back to the piano after choosing from a menu.
  document.querySelectorAll('select').forEach(s => s.addEventListener('change', () => s.blur()));

  // --- Show/hide ---
  const waveform = I.createWaveform($('waveformCanvas'), () => [...notes.values()].map(n => n.voice), () => engine.volume);
  waveform.start();
  function toggle(button, element, name, onChange = () => {}) {
    button.addEventListener('click', () => {
      element.hidden = !element.hidden;
      button.textContent = (element.hidden ? 'Show ' : 'Hide ') + name;
      onChange(!element.hidden);
    });
  }
  toggle($('toggleChorale'), $('choraleContainer'), 'Chorale Image');
  toggle($('toggleWaveform'), $('waveformContainer'), 'Waveform', on => (on ? waveform.start() : waveform.stop()));

  // --- MIDI ---
  function onMessage({ data: [status, note, velocity = 0] }) {
    const command = status & 0xf0; // any channel
    if (command === 0x90 && velocity > 0) pressKey(note - 60, 'midi');
    else if (command === 0x80 || command === 0x90) release(note - 60, 'midi');
  }
  if (navigator.requestMIDIAccess) {
    navigator.requestMIDIAccess().then(access => {
      const listen = () => access.inputs.forEach(input => { input.onmidimessage = onMessage; });
      listen();
      access.onstatechange = listen; // devices plugged in later
    }, () => console.warn('MIDI access not available.'));
  }
})(window.Intonation);
