// Instrument definitions. To add one, add an entry to `timbres`; every page picks it up.
//
//   harmonics  relative strength of 1f, 2f, 3f... as heard at middle C
//   formants   [centre Hz, strength, width in octaves] resonances that stay put as the pitch
//              moves (instrument body, vocal tract), so low and high notes differ in colour
//   attack     seconds to full level;  bloom: how much later the upper harmonics arrive
//   decay      seconds; present only for struck/plucked sounds that die away
//   breath     level of air noise;  flicker: slow random wavering of the harmonics
//   room       amount of reverb
//
// All harmonics are exact integer multiples. (Real piano strings are slightly stretched, which
// would make even a just third beat; that is left out on purpose.)
window.Intonation = window.Intonation || {};
(function (I) {
  const C4 = I.tuning.BASE_FREQ;

  function resonance(f, formants) {
    if (!formants) return 1;
    return formants.reduce((sum, [fc, gain, width]) =>
      sum + gain * Math.exp(-Math.pow(Math.log2(f / fc) / width, 2)), 0.06);
  }

  const natural = { attack: 0.06, bloom: 0.6, flicker: 0.12, room: 0.22 };

  // Voices: a smooth 1/n glottal source shaped by the resonances of the vowel.
  function voice(label, formants) {
    const h = Array.from({ length: 20 }, (_, i) => resonance((i + 1) * C4, formants) / (i + 1));
    const max = Math.max(...h);
    return { ...natural, label, group: 'Voices', attack: 0.09, breath: 0.006, formants, harmonics: h.map(a => a / max) };
  }

  const inst = (label, group, spec) => ({ ...natural, label, group, ...spec });
  // A mixture is overtones and nothing else: every other parameter is off, or the same for all.
  const MIXTURES = 'Overtone mixtures';
  const mix = (label, harmonics) => ({ label, group: MIXTURES, harmonics, attack: 0.01, bloom: 0, flicker: 0, room: 0 });
  const isMixture = t => t.group === MIXTURES;

  const timbres = {
    pure: mix('Pure (1f only)', [1, 0, 0, 0, 0, 0, 0, 0]),
    default: mix('Default Mix', [1, 0.5, 0.33, 0.25, 0.2, 0.17, 0.15, 0.13]),
    clarinet: mix('Odd harmonics only', [1, 0, 0.5, 0, 0.25, 0, 0.1, 0]),
    organ: mix('Drawbar Organ', [1, 0.8, 0.6, 0.8, 0.4, 0.3, 0.2, 0.5]),
    vowel_ah: mix('Vowel Ah', [0.8, 1.0, 0.9, 0.5, 0.2, 0, 0, 0]),
    vowel_oo: mix('Vowel Oo', [1.0, 0.4, 0.1, 0, 0, 0, 0, 0]),
    vowel_ee: mix('Vowel Ee', [1.0, 0.2, 0.1, 0.1, 0.4, 0.7, 1.0, 0.8]),
    bell: mix('Bell', [1.0, 0.3, 0.3, 0.0, 0.0, 0.0, 0.8, 0.2]),

    flute: inst('Flute', 'Winds', {
      harmonics: [1, 0.5, 0.22, 0.09, 0.05, 0.025, 0.012, 0.006], attack: 0.09, breath: 0.035, flicker: 0.16,
    }),
    clarinet_natural: inst('Clarinet', 'Winds', {
      harmonics: [1, 0.04, 0.7, 0.06, 0.42, 0.08, 0.26, 0.12, 0.17, 0.11, 0.1, 0.07, 0.06, 0.04, 0.03, 0.02],
      attack: 0.05, breath: 0.006, flicker: 0.07,
    }),
    oboe: inst('Oboe', 'Winds', {
      harmonics: [0.55, 0.7, 0.9, 1, 0.75, 0.4, 0.25, 0.2, 0.17, 0.14, 0.11, 0.09, 0.06, 0.04, 0.03, 0.02],
      formants: [[1100, 1, 0.9], [2900, 0.4, 0.5]], attack: 0.04, breath: 0.004,
    }),
    sax: inst('Saxophone', 'Winds', {
      harmonics: [0.9, 1, 0.75, 0.62, 0.42, 0.34, 0.26, 0.2, 0.16, 0.12, 0.09, 0.07, 0.05, 0.04, 0.03, 0.02],
      formants: [[600, 1, 1.3], [1700, 0.45, 0.7]], attack: 0.045, breath: 0.014,
    }),
    trumpet: inst('Trumpet', 'Brass', {
      harmonics: [0.6, 0.85, 1, 0.95, 0.82, 0.66, 0.5, 0.38, 0.28, 0.21, 0.15, 0.11, 0.08, 0.055, 0.04, 0.03, 0.02, 0.015],
      formants: [[1200, 1, 1.4]], attack: 0.04, bloom: 1.6, flicker: 0.08,
    }),
    horn: inst('French Horn', 'Brass', {
      harmonics: [1, 0.85, 0.55, 0.32, 0.18, 0.1, 0.06, 0.035, 0.02, 0.012],
      formants: [[400, 1, 1.4]], attack: 0.07, bloom: 1.8, flicker: 0.09, room: 0.32,
    }),
    strings: inst('Bowed String', 'Strings', {
      harmonics: [1, 0.62, 0.5, 0.33, 0.3, 0.2, 0.17, 0.15, 0.13, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05, 0.045, 0.04, 0.03, 0.025, 0.02],
      formants: [[290, 0.8, 0.5], [500, 0.9, 0.5], [1100, 0.6, 0.6], [2700, 0.7, 0.7]],
      attack: 0.13, bloom: 0.4, breath: 0.006, flicker: 0.2, room: 0.3,
    }),
    guitar: inst('Plucked String', 'Strings', {
      harmonics: [1, 0.75, 0.5, 0.2, 0.28, 0.22, 0.14, 0.05, 0.09, 0.07, 0.04, 0.02],
      attack: 0.003, bloom: 0, decay: 1.1, damping: 0.35, flicker: 0,
    }),
    piano: inst('Piano', 'Strings', {
      harmonics: [1, 0.55, 0.32, 0.24, 0.17, 0.12, 0.05, 0.05, 0.06, 0.04, 0.03, 0.02, 0.012],
      attack: 0.004, bloom: 0, decay: 1.6, damping: 0.25, flicker: 0,
    }),
    choir_ah: voice('Sung "Ah"', [[720, 1, 0.4], [1150, 0.6, 0.3], [2700, 0.35, 0.3]]),
    choir_oh: voice('Sung "Oh"', [[450, 1, 0.45], [830, 0.5, 0.3], [2600, 0.15, 0.3]]),
    choir_oo: voice('Sung "Oo"', [[320, 1, 0.5], [800, 0.12, 0.3], [2400, 0.05, 0.3]]),
    choir_ee: voice('Sung "Ee"', [[300, 1, 0.5], [2300, 0.6, 0.25], [3000, 0.6, 0.3]]),
  };

  // Strength of each harmonic for a note at frequency f0.
  function partialAmps(timbre, f0) {
    return timbre.harmonics.map((a, i) =>
      a * resonance((i + 1) * f0, timbre.formants) / resonance((i + 1) * C4, timbre.formants));
  }

  // The same overtone recipe with everything else about the instrument removed.
  const overtonesOnly = t => mix(t.label, t.harmonics);

  // What an instrument does besides its overtone recipe, read from the actual settings.
  function describe(t) {
    if (isMixture(t)) return [];
    const list = [];
    const ms = Math.round(t.attack * 1000);
    list.push(['Attack', `reaches full level in about ${ms} ms (mixtures: 10 ms)` +
      (t.bloom ? `; upper overtones arrive ${t.bloom > 1 ? 'clearly' : 'slightly'} later` : '')]);
    if (t.decay) list.push(['Decay', 'dies away like a struck or plucked string, upper overtones first']);
    if (t.formants) {
      list.push(['Resonance', `boosts whatever falls near ${t.formants.map(f => f[0]).join(', ')} Hz, so the overtone balance changes from note to note`]);
    }
    if (t.breath) list.push(['Noise', `${t.breath > 0.02 ? 'clearly audible' : t.breath > 0.01 ? 'some' : 'a trace of'} breath or bow noise`]);
    if (t.flicker) list.push(['Flicker', `overtones waver randomly in loudness (about ${Math.round(t.flicker * 100)}%)`]);
    if (t.room) list.push(['Room', `${t.room >= 0.3 ? 'more' : 'light'} reverb`]);
    return list;
  }

  function showDescription(el, t) {
    const items = describe(t);
    el.innerHTML = items.length
      ? '<b>Added beyond overtones:</b><ul>' + items.map(([k, v]) => `<li><b>${k}:</b> ${v}</li>`).join('') + '</ul>'
      : '<b>Overtones only:</b> nothing else is added to this sound.';
  }

  // Fill a <select>. kind limits it to 'mixture' or 'instrument'; sustainedOnly drops sounds
  // that die away while you are still adjusting them.
  function fillSelect(select, { selected, kind, sustainedOnly = false } = {}) {
    const groups = {};
    for (const [id, t] of Object.entries(timbres)) {
      if (sustainedOnly && t.decay) continue;
      if (kind && isMixture(t) !== (kind === 'mixture')) continue;
      if (!groups[t.group]) {
        groups[t.group] = document.createElement('optgroup');
        groups[t.group].label = isMixture(t) ? MIXTURES : 'Instruments: ' + t.group;
        select.appendChild(groups[t.group]);
      }
      groups[t.group].appendChild(new Option(t.label, id));
    }
    select.value = selected;
  }

  I.timbres = { all: timbres, partialAmps, overtonesOnly, showDescription, fillSelect };
})(window.Intonation);
