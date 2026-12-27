(function (I) {
  const { tuning, timbres } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();

  const MEMBERS = ['Root', 'Third', 'Fifth', 'Seventh'];
  const CHORDS = {
    major: { label: 'Major triad', notes: [0, 4, 7] },
    minor: { label: 'Minor triad', notes: [0, 3, 7] },
    dom7: { label: 'Dominant 7th', notes: [0, 4, 7, 10] },
    maj7: { label: 'Major 7th', notes: [0, 4, 7, 11] },
    min7: { label: 'Minor 7th', notes: [0, 3, 7, 10] },
  };
  const SILENT = -36; // bottom of the slider, in dB, means off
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

  const rows = MEMBERS.map((name, i) => {
    const row = document.createElement('div');
    row.className = 'balance-row';
    row.innerHTML = `<b>${name}</b><input class="big-slider" type="range" min="${SILENT}" max="6" step="0.5" aria-label="${name} level"><output></output>`;
    const input = row.querySelector('input');
    input.addEventListener('input', () => { slots[slot][i] = +input.value; refresh(); });
    $('levels').appendChild(row);
    return { row, input, output: row.querySelector('output') };
  });

  function refresh() {
    rows.forEach(({ row, input, output }, i) => {
      const db = slots[slot][i];
      row.hidden = i >= notes().length;
      input.value = db;
      output.textContent = db <= SILENT ? 'off' : (db > 0 ? '+' : '') + db.toFixed(1) + ' dB';
      if (voices && voices[i]) voices[i].setLevel(gain(db));
    });
    for (const s of ['A', 'B']) $('slot' + s).setAttribute('aria-pressed', s === slot);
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
  $('scramble').addEventListener('click', () => setLevels(MEMBERS.map(() => Math.round(Math.random() * 48) / 2 - 18)));

  I.createWaveform($('waveformCanvas'), () => (voices || []).filter(v => v.level > 0), () => engine.volume).start();
  refresh();
})(window.Intonation);
