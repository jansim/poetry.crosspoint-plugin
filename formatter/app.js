// The page: an EPUB goes in (import.js), poems and their look are chosen, and
// a new EPUB comes out (the plugin's epub.js).
(function () {
  'use strict';
  const { typeset, preview, fileName } = PoetryEpub;
  const { DEFAULTS } = PoetryEpub;
  const { readEpub, MODES } = PoetryImport;
  const $ = (id) => document.getElementById(id);
  const say = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  let book = null;      // the open EPUB
  let pieces = [];      // its poems, in the order shown: {title, lines, count, place, on, keep, original, at, key, li}
  let current = null;   // the piece in the preview, or null for the cover

  // ---- the look, remembered for the next visit ----------------------------------------

  const CHECKS = ['indents', 'poets'], NUMBERS = ['size', 'stanzas'], LISTS = { ornaments: poetryOrnament.CHOICES, cover: poetryCover.CHOICES }, STORE = 'poetry-formatter';
  for (const [id, choices] of Object.entries(LISTS)) $(id).append(...Object.entries(choices).map(([value, label]) => new Option(label, value)));
  function showLook(look) {
    for (const id of CHECKS) $(id).checked = look[id];
    for (const id of [...NUMBERS, ...Object.keys(LISTS)]) {
      $(id).value = String(look[id]);
      if (!$(id).value) $(id).value = String(DEFAULTS[id]);
    }
  }
  const look = () => ({
    ...Object.fromEntries(NUMBERS.map(id => [id, +$(id).value])), ...Object.fromEntries(CHECKS.map(id => [id, $(id).checked])),
    ...Object.fromEntries(Object.keys(LISTS).map(id => [id, $(id).value])),
  });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* no storage */ }
  showLook({ ...DEFAULTS, ...saved });

  // ---- the new book -------------------------------------------------------------------

  const chosen = () => pieces.filter(p => p.on);
  const poemOf = (p) => ({ title: p.title, author: $('author').value.trim(), lines: p.lines, original: p.keep ? p.original : undefined });
  const bookTitle = () => $('title').value.trim() || (chosen().length === 1 ? chosen()[0].title : 'Poems');
  const make = () => typeset({ title: bookTitle(), poems: chosen().map(poemOf), options: look(), source: book.metadata(bookTitle(), $('author').value.trim()), picture: book.picture });

  // ---- preview ------------------------------------------------------------------------

  const paper = document.createElement('div'), sheet = paper.attachShadow({ mode: 'open' });
  let coverUrl = '', drawn = 0;

  // A chapter as it is in the book, in a frame where its scripts cannot run.
  const urls = new Map();   // of its pictures and fonts
  function asHtml(xhtml) {   // which has no <a/>
    const from = new DOMParser().parseFromString(`<div xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">${xhtml}</div>`, 'application/xhtml+xml');
    const to = document.implementation.createHTMLDocument('');
    to.body.append(to.importNode(from.documentElement, true));
    return to.body.innerHTML;
  }
  function originalFrame({ pages, files }) {
    const urlOf = (f) => urls.get(f) || urls.set(f, URL.createObjectURL(new Blob([f.data], { type: f.type }))).get(f);
    const byName = new Map(files.map(f => [f.name, f]));
    const linked = (text) => text.replace(/(["']|&quot;)(original-\d+\.\w+)\1/g, (m, q, name) => (byName.has(name) ? q + urlOf(byName.get(name)) + q : m));
    const css = files.filter(f => f.type === 'text/css').map(f => linked(f.data)).join('\n').replace(/<\//g, '<\\/');
    const frame = document.createElement('iframe');
    frame.title = 'Preview of the original';
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.srcdoc = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src blob: data:; font-src blob: data:">` +
      `<style>body { margin: 0; padding: 16px 14px; font: 17px/1.35 Georgia, serif; } img, svg { max-width: 100%; height: auto; } a { pointer-events: none; }</style><style>${css}</style>` +
      asHtml(linked(pages.map(p => p.html).join('\n')));
    return frame;
  }

  // the pages to leaf through: the cover and the ticked poems
  const pages = () => [...(chosen().length ? [null] : []), ...chosen()];

  function show(keepPlace = false) {
    const list = pages();
    if (!list.includes(current) && !(current && pieces.includes(current))) current = list[0] ?? null;
    const at = list.indexOf(current), top = $('screen').scrollTop;
    for (const p of pieces) p.li.classList.toggle('current', p === current);
    showFold();
    clearTimeout(drawn);
    $('keep').disabled = !current;
    $('keep').checked = !!current?.keep;
    if (current?.keep) {
      if ($('screen').firstChild !== current.frame) $('screen').replaceChildren(current.frame ||= originalFrame(current.original));
    } else if (current) {
      const { css, html } = preview(poemOf(current), look());
      // the reader adds half a line below a stanza, unless its Extra Paragraph Spacing is off
      sheet.innerHTML = `<style>:host { display: block; padding: 16px 14px; font: 17px/1.35 Georgia, serif; } ${css} p.end, p.prose { padding-bottom: 0.65em; } .ornament img { mix-blend-mode: multiply; }</style>${html}`;
      $('screen').replaceChildren(paper);
    } else if (list.length) {
      drawn = setTimeout(() => {   // waits for a pause in typing, as it makes the whole book
        const img = new Image(), old = coverUrl;
        img.alt = 'Cover';
        img.src = coverUrl = URL.createObjectURL(new Blob([make().cover], { type: book.picture?.type || 'image/png' }));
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
  const leaf = (by) => { const list = pages(), to = list.indexOf(current) + by; if (to in list) { current = list[to]; show(); (current?.li.hidden ? fold.li : current?.li)?.scrollIntoView({ block: 'nearest' }); } };
  $('back').onclick = () => leaf(-1);
  $('next').onclick = () => leaf(1);
  $('keep').onchange = async () => {
    const p = current, keep = $('keep').checked;
    try {
      if (keep) p.original ||= await book.keep(p.place);
      p.keep = keep;
      p.update();
    } catch (e) {
      say(`Could not keep ${p.title} as it is: ${e.message}`, true);
    }
    show();
  };

  // ---- the list of poems --------------------------------------------------------------

  function addRow(p) {
    const li = document.createElement('li'), tick = document.createElement('input'), open = document.createElement('button');
    const title = document.createElement('span'), count = document.createElement('small');
    tick.type = 'checkbox';
    tick.setAttribute('aria-label', `Include ${p.title}`);
    title.textContent = p.title;
    open.type = 'button';
    open.append(title, count);
    li.append(tick, open);
    p.li = li;
    p.update = () => {
      tick.checked = p.on;
      count.textContent = p.keep ? 'unchanged' : plural(p.count, 'line');
      li.classList.toggle('off', !p.on);
    };
    tick.onchange = () => { p.on = tick.checked; p.update(); show(true); };
    open.onclick = () => { current = p; show(); };
    p.update();
  }

  // The middle of the book, where all is ticked, is folded into one row. What needs a look
  // is where the poems begin and end: EDGE of them stay in view next to either end.
  const EDGE = 4;
  const fold = { li: document.createElement('li'), button: document.createElement('button'), label: document.createElement('span'), count: document.createElement('small'), pieces: [], open: false };
  fold.li.className = 'fold';
  fold.button.type = 'button';
  fold.button.append(fold.label, fold.count);
  fold.li.append(fold.button);
  fold.button.onclick = () => { fold.open = !fold.open; showFold(); };

  function findFold() {
    let from = 0, to = 0;   // the longest run of ticked pieces
    for (let i = 0, start = 0; i < pieces.length; i++) {
      if (!pieces[i].on) start = i + 1;
      else if (i + 1 - start > to - from) [from, to] = [start, i + 1];
    }
    const middle = pieces.slice(from + 1 + EDGE, Math.max(to - EDGE, 0));
    fold.pieces = middle.length > 2 ? middle : [];
    fold.open = false;
  }

  function showFold() {
    const inUse = fold.pieces.length > 0 && $('order').value === 'book', closed = inUse && !fold.open;
    const ticked = fold.pieces.filter(p => p.on).length;
    fold.li.hidden = !inUse;
    for (const p of fold.pieces) p.li.hidden = closed;
    fold.button.setAttribute('aria-expanded', String(!closed));
    fold.label.textContent = closed ? `Show ${fold.pieces.length} more` : `Hide these ${fold.pieces.length}`;
    fold.count.textContent = ticked === fold.pieces.length ? 'all ticked' : `${ticked || 'none'} ticked`;
    fold.li.classList.toggle('current', closed && fold.pieces.includes(current));
  }

  function sort() {
    const shuffled = $('order').value === 'shuffle';
    pieces.sort((a, b) => (shuffled ? a.key - b.key : a.at - b.at));
    $('again').hidden = !shuffled;
    $('poems').replaceChildren(...pieces.flatMap(p => (p === fold.pieces[0] ? [fold.li, p.li] : [p.li])));
    show(true);
  }

  function divide() {
    pieces = book.split($('mode').value).map(({ title, lines, count, place, likely }, at) => ({ title, lines, count, place, keep: false, on: likely, at, key: Math.random() }));
    pieces.forEach(addRow);
    findFold();
    current = null;
    $('hint').textContent = pieces.length
      ? 'Pages at the start and end of the book that do not look like poems are not ticked. Click one to check it, or to leave it as it is in the book. If poems are cut or run together, divide the book another way.'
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
  for (const id of [...NUMBERS, ...CHECKS, ...Object.keys(LISTS)]) {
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
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      $('mode').replaceChildren(...Object.entries(MODES).map(([value, label]) => new Option(label, value)));
      $('title').value = book.title;
      $('author').value = book.author;
      $('cover-choice').hidden = !!book.picture;   // it keeps its own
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
