// Temperaments and pitch arithmetic. No audio, no DOM.
window.Intonation = window.Intonation || {};
(function (I) {
  const BASE_FREQ = 261.63; // C4
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const JUST = [1, 25 / 24, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];
  const FIFTH = Math.pow(5, 1 / 4); // quarter-comma meantone fifth
  // Position on the chain of fifths for C, Db, D, Eb, E, F, F#, G, Ab, A, Bb, B
  const MEANTONE = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5].map(n => {
    let r = Math.pow(FIFTH, n);
    while (r < 1) r *= 2;
    while (r >= 2) r /= 2;
    return r;
  });

  // Ratios above C for each of the 12 pitch classes.
  const temperaments = {
    equal: { label: 'Equal Temperament', ratios: NOTE_NAMES.map((_, i) => Math.pow(2, i / 12)) },
    just: { label: 'Just Intonation', ratios: JUST },
    septimal: { label: 'Just + harmonic 7th (7:4)', ratios: JUST.map((r, i) => (i === 10 ? 7 / 4 : r)) },
    meantone: { label: 'Meantone Temperament', ratios: MEANTONE },
    pythagorean: {
      label: 'Pythagorean Intonation',
      ratios: [1, 256 / 243, 9 / 8, 32 / 27, 81 / 64, 4 / 3, 729 / 512, 3 / 2, 128 / 81, 27 / 16, 16 / 9, 243 / 128],
    },
  };

  const mod12 = n => ((n % 12) + 12) % 12;

  // Frequency of a key, given in semitones from C4.
  function freq(offset, temperament) {
    return BASE_FREQ * temperaments[temperament].ratios[mod12(offset)] * Math.pow(2, Math.floor(offset / 12));
  }

  const centsToRatio = c => Math.pow(2, c / 1200);
  const ratioToCents = r => 1200 * Math.log2(r);

  const midiToFreq = n => 440 * Math.pow(2, (n - 69) / 12);

  // Nearest equal-tempered note (A4 = 440), e.g. { name: 'A4', cents: -3.2 }
  function nearestNote(f) {
    const midi = 69 + 12 * Math.log2(f / 440);
    const n = Math.round(midi);
    return { name: NOTE_NAMES[mod12(n)] + (Math.floor(n / 12) - 1), cents: (midi - n) * 100 };
  }

  I.tuning = { BASE_FREQ, NOTE_NAMES, temperaments, mod12, freq, centsToRatio, ratioToCents, midiToFreq, nearestNote };
})(window.Intonation);
