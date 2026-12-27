// Shared page header. To add a page, add it here.
window.Intonation = window.Intonation || {};
(function (I) {
  const PAGES = [
    ['index.html', 'Keyboard'],
    ['third.html', 'Tune the Third'],
    ['balance.html', 'Chord Balance'],
    ['pulse.html', 'Rhythm to Pitch'],
  ];
  const here = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  const nav = document.createElement('nav');
  for (const [href, label] of PAGES) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (href === here + '.html') a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  }
  document.body.prepend(nav);

  // Space bar presses the page's main play button, unless a control already uses it.
  I.spaceToggles = button => window.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat || e.target.matches('button, select, a, input[type="text"]')) return;
    e.preventDefault();
    button.click();
  });
})(window.Intonation);
