# Intonation

Browser demos of overtones and intonation for musicians and mathematicians. No build step or
dependencies: open `index.html`.

| Page | Idea |
| --- | --- |
| `index.html` | Keyboard with temperaments, instruments, a harmonic mixer, a chorale (keys Q to O) and MIDI input |
| `phantom.html` | Remove the fundamental and still hear its pitch; step through with the arrow keys |
| `third.html` | Slide the third of a C major chord until it sounds in tune |
| `balance.html` | Set the loudness of a chord's third, fifth and seventh against its root |
| `pulse.html` | Speed up a beat until it becomes a pitch, and polyrhythms until they become chords |

On the activity pages the space bar starts and stops the sound.

## Code

- `js/tuning.js`: temperaments and pitch arithmetic
- `js/timbres.js`: instrument definitions; add an entry and it appears in every menu
- `js/audio.js`: sound engine (`Engine`, and one `Voice` per note)
- `js/waveform.js`: waveform display
- `js/nav.js`: page header; list new pages here
- `js/pages/`: one script per page

The files are plain scripts sharing `window.Intonation`, not ES modules, because browsers refuse
to load modules from pages opened directly from disk.

Overtone mixtures are harmonics and nothing else. Instruments add attack, resonance, noise and so on;
each page lists what the chosen one adds, generated from its settings in `js/timbres.js`.

The instruments are synthesised from approximate spectra, not recordings, so every harmonic is an
exact multiple of the fundamental and tuning differences are heard cleanly.
