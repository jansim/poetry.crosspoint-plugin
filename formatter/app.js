// The page: an EPUB goes in (import.js), poems and their look are chosen, and
// a new EPUB comes out (the plugin's epub.js).
(function () {
  'use strict';
  const { typeset, preview, fileName } = PoetryEpub;
  const DEFAULTS = { ...PoetryEpub.DEFAULTS, size: 1 };   // the text size set on the reader
  const { readEpub, MODES } = PoetryImport;
  const $ = (id) => document.getElementById(id);
  const say = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  let book = null;      // the open EPUB
  let pieces = [];      // its poems, in the order shown: {title, lines, count, on, at, key, li}
  let current = null;   // the piece in the preview, or null for the cover

  // ---- the look, remembered for the next visit ----------------------------------------

  const CHECKS = ['indents', 'poets'], NUMBERS = ['size', 'stanzas'], STORE = 'poetry-formatter';
  function showLook(look) {
    for (const id of CHECKS) $(id).checked = look[id];
    for (const id of NUMBERS) {
      $(id).value = String(look[id]);
      if (!$(id).value) $(id).value = String(DEFAULTS[id]);
    }
  }
  const look = () => ({
    ...Object.fromEntries(NUMBERS.map(id => [id, +$(id).value])), ...Object.fromEntries(CHECKS.map(id => [id, $(id).checked])),
  });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* no storage */ }
  showLook({ ...DEFAULTS, ...saved });

  // ---- the new book -------------------------------------------------------------------

  const chosen = () => pieces.filter(p => p.on);
  const poemOf = (p) => ({ title: p.title, author: $('author').value.trim(), lines: p.lines });
  const bookTitle = () => $('title').value.trim() || (chosen().length === 1 ? chosen()[0].title : 'Poems');
  const make = () => typeset({ title: bookTitle(), poems: chosen().map(poemOf), options: look() });

  // ---- preview ------------------------------------------------------------------------

  const paper = document.createElement('div'), sheet = paper.attachShadow({ mode: 'open' });
  let coverUrl = '', drawn = 0;

  // the pages to leaf through: the cover and the ticked poems
  const pages = () => [...(chosen().length ? [null] : []), ...chosen()];

  function show(keepPlace = false) {
    const list = pages();
    if (!list.includes(current) && !(current && pieces.includes(current))) current = list[0] ?? null;
    const at = list.indexOf(current), top = $('screen').scrollTop;
    for (const p of pieces) p.li.classList.toggle('current', p === current);
    clearTimeout(drawn);
    if (current) {
      const { css, html } = preview(poemOf(current), look());
      // the reader adds half a line below a stanza, unless its Extra Paragraph Spacing is off
      sheet.innerHTML = `<style>:host { display: block; padding: 16px 14px; font: 17px/1.35 Georgia, serif; } ${css} p.end { padding-bottom: 0.65em; }</style>${html}`;
      $('screen').replaceChildren(paper);
    } else if (list.length) {
      drawn = setTimeout(() => {   // waits for a pause in typing, as it makes the whole book
        const img = new Image(), old = coverUrl;
        img.alt = 'Cover';
        img.src = coverUrl = URL.createObjectURL(new Blob([make().cover], { type: 'image/png' }));
        $('screen').replaceChildren(img);
        URL.revokeObjectURL(old);
      }, 150);
    } else {
      $('screen').replaceChildren();
    }
    $('screen').scrollTop = keepPlace ? top : 0;
    const n = chosen().length;
    $('where').textContent = !n && !current ? 'No poems ticked' : !current ? 'Cover' : at < 0 ? 'Not in the book' : `Poem ${chosen().indexOf(current) + 1} of ${n}`;
    $('back').disabled = at <= 0;
    $('next').disabled = at < 0 ? !list.length : at === list.length - 1;
    $('download').disabled = !n;
    $('download').textContent = n ? `Download EPUB (${plural(n, 'poem')})` : 'Download EPUB';
  }
  const leaf = (by) => { const list = pages(), to = list.indexOf(current) + by; if (to in list) { current = list[to]; show(); current?.li.scrollIntoView({ block: 'nearest' }); } };
  $('back').onclick = () => leaf(-1);
  $('next').onclick = () => leaf(1);

  // ---- the list of poems --------------------------------------------------------------

  function addRow(p) {
    const li = document.createElement('li'), tick = document.createElement('input'), open = document.createElement('button');
    const title = document.createElement('span'), count = document.createElement('small');
    tick.type = 'checkbox';
    tick.setAttribute('aria-label', `Include ${p.title}`);
    title.textContent = p.title;
    open.type = 'button';
    count.textContent = plural(p.count, 'line');
    open.append(title, count);
    li.append(tick, open);
    p.li = li;
    p.update = () => {
      tick.checked = p.on;
      li.classList.toggle('off', !p.on);
    };
    tick.onchange = () => { p.on = tick.checked; p.update(); show(true); };
    open.onclick = () => { current = p; show(); };
    p.update();
  }

  function sort() {
    const shuffled = $('order').value === 'shuffle';
    pieces.sort((a, b) => (shuffled ? a.key - b.key : a.at - b.at));
    $('again').hidden = !shuffled;
    $('poems').replaceChildren(...pieces.map(p => p.li));
    show(true);
  }

  function divide() {
    pieces = book.split($('mode').value).map(({ title, lines, count, likely }, at) => ({ title, lines, count, on: likely, at, key: Math.random() }));
    pieces.forEach(addRow);
    current = null;
    $('hint').textContent = pieces.length
      ? 'Pages at the start and end of the book that do not look like poems are not ticked. Click one to check it. If poems are cut or run together, divide the book another way.'
      : 'Nothing found this way. Divide the book another way.';
    sort();
  }

  $('mode').onchange = divide;
  $('order').onchange = sort;
  $('again').onclick = () => { for (const p of pieces) p.key = Math.random(); sort(); };
  for (const [id, on] of [['all', true], ['none', false]]) {
    $(id).onclick = () => { for (const p of pieces) { p.on = on; p.update(); } show(true); };
  }
  $('title').oninput = $('author').oninput = () => show(true);
  for (const id of [...NUMBERS, ...CHECKS]) {
    $(id).onchange = () => {
      try { localStorage.setItem(STORE, JSON.stringify(look())); } catch (e) { /* no storage */ }
      show(true);
    };
  }

  // ---- in and out ---------------------------------------------------------------------

  async function open(file) {
    if (!file || $('file').disabled) return;
    $('file').disabled = true;
    say('Reading…');
    try {
      const next = await readEpub(await file.arrayBuffer(), (i, n) => say(`Reading part ${i} of ${n}…`));
      book = next;
      $('mode').replaceChildren(...Object.entries(MODES).map(([value, label]) => new Option(label, value)));
      $('title').value = book.title;
      $('author').value = book.author;
      $('drop').classList.add('small');
      $('drop-title').textContent = `${file.name} · choose another`;
      $('work').hidden = false;
      divide();
      say('');
    } catch (e) {
      say(`Could not read ${file.name}: ${e.message}`, true);
    }
    $('file').disabled = false;
    $('file').value = '';
  }
  $('file').onchange = () => open($('file').files[0]);
  // anywhere on the page, so that a near miss does not leave it
  addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
  addEventListener('drop', (e) => { e.preventDefault(); $('drop').classList.remove('over'); open(e.dataTransfer.files[0]); });

  $('download').onclick = () => {
    try {
      const a = document.createElement('a'), name = fileName(bookTitle());
      a.href = URL.createObjectURL(new Blob([make().bytes], { type: 'application/epub+zip' }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Downloaded ${name}.`);
    } catch (e) {
      say(`Could not make the book: ${e.message}`, true);
    }
  };
})();
