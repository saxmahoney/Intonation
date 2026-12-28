(function (I) {
  const { tuning, timbres } = I;
  const $ = id => document.getElementById(id);
  const engine = new I.Engine();
  const ROOT = tuning.BASE_FREQ;
  const slider = $('triadSlider');
  const LOW = +slider.min, HIGH = +slider.max;

  const TARGETS = [
    { name: 'Just/Mean', ratio: 5 / 4, color: '#44ff44' },
    { name: 'Equal', ratio: Math.pow(2, 4 / 12), color: '#ff6666' },
    { name: 'Pyth', ratio: 81 / 64, color: '#ffff44' },
  ];

  let cents = +slider.value; // the third above C: the one source of truth
  let voices = null;         // [root, third, fifth] while playing

  // Every control goes through here, so slider, buttons, readout and sound always agree.
  function setCents(c) {
    cents = Math.min(HIGH, Math.max(LOW, c));
    slider.value = cents;
    const ratio = tuning.centsToRatio(cents);
    const beats = Math.abs(4 * ratio - 5) * ROOT; // E's 4th harmonic against C's 5th
    $('ratio').textContent = ratio.toFixed(4);
    $('cents').textContent = cents.toFixed(1);
    $('beats').textContent = beats < 0.05 ? 'none' : beats.toFixed(1) + ' / sec';
    if (voices) voices[1].setFrequency(ROOT * ratio);
  }

  function play() {
    const timbre = timbres.all[$('timbre').value];
    voices = [1, tuning.centsToRatio(cents), 3 / 2].map(r => engine.play(ROOT * r, { timbre }));
    $('triadToggle').textContent = 'Stop Trio';
  }
  function stop() {
    voices.forEach(v => v.stop());
    voices = null;
    $('triadToggle').textContent = 'Play Trio';
  }

  timbres.fillSelect($('timbre'), { selected: 'sax', sustainedOnly: true });
  const describe = () => timbres.showDescription($('about'), timbres.all[$('timbre').value]);
  $('timbre').addEventListener('change', describe);
  describe();
  $('timbre').addEventListener('change', () => { if (voices) { stop(); play(); } });
  $('volume').addEventListener('input', e => { engine.volume = +e.target.value; });
  $('triadToggle').addEventListener('click', () => (voices ? stop() : play()));
  I.spaceToggles($('triadToggle'));
  slider.addEventListener('input', () => setCents(+slider.value));
  $('nudgeDown').addEventListener('click', () => setCents(cents - 1));
  $('nudgeUp').addEventListener('click', () => setCents(cents + 1));

  for (const { name, ratio, color } of TARGETS) {
    const target = tuning.ratioToCents(ratio);
    const marker = document.createElement('div');
    marker.className = 'marker';
    marker.style.setProperty('--p', (target - LOW) / (HIGH - LOW));
    marker.style.color = color;
    marker.innerHTML = `<span>${name}</span>`;
    $('markers').appendChild(marker);

    const jump = document.createElement('button');
    jump.textContent = 'Go to ' + name;
    jump.style.color = color;
    jump.addEventListener('click', () => setCents(target));
    $('jumps').appendChild(jump);
  }
  $('toggleMarkers').addEventListener('click', e => {
    const show = $('markers').classList.toggle('shown');
    $('answers').hidden = !show;
    e.target.textContent = show ? 'Hide Markers' : 'Show Markers';
  });

  I.createWaveform($('waveformCanvas'), () => voices || [], () => engine.volume).start();
  setCents(cents);
})(window.Intonation);
