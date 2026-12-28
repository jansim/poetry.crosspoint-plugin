// The page: an EPUB goes in (import.js), poems and their look are chosen, and
// a new EPUB comes out (the plugin's epub.js).
(function () {
  'use strict';
  const { typeset, preview, fileName, crc32 } = PoetryEpub;
  const { READERS, findReader } = poetryCover;
  const DEFAULTS = { ...PoetryEpub.DEFAULTS, poets: false, reader: Object.keys(READERS)[0] };
  const { readEpub, MODES } = PoetryImport;
  const $ = (id) => document.getElementById(id);
  const say = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  let book = null;      // the open EPUB, with an id
  let opened = 0;
  let pieces = [];      // its poems, in the order shown: {title, lines, count, place, on, keep, original, at, key, li}
  let current = null;   // the piece in the preview, or null for the cover

  // ---- the look, remembered for the next visit ----------------------------------------

  const CHECKS = ['indents', 'poets'], NUMBERS = ['size', 'stanzas', 'variants'], LISTS = { reader: Object.fromEntries(Object.entries(READERS).map(([id, { name, screen }]) => [id, `${name} (${screen.join(' × ')})`])) }, STORE = 'poetry-formatter';
  for (const [id, choices] of Object.entries(LISTS)) $(id).append(...Object.entries(choices).map(([value, label]) => new Option(label, value)));
  // Fills an element with pictures to choose from. Returns a map of {label, input, shown} by
  // value; pictures go into shown.
  function createPicker(id, choices, onChoose) {
    return new Map(Object.entries(choices).map(([value, name]) => {
      const label = document.createElement('label'), input = document.createElement('input'), shown = document.createElement('span'), text = document.createElement('span');
      Object.assign(input, { type: 'radio', name: id, value, onchange: () => onChoose(value) });
      shown.className = 'shown';
      text.className = 'name';
      text.textContent = name;
      label.append(input, shown, text);
      $(id).append(label);
      return [value, { label, input, shown }];
    }));
  }
  function showPictures(shown, pictures) {   // each as {data, type}
    const old = [...shown.children];
    shown.replaceChildren(...pictures.map(({ data, type }) => Object.assign(new Image(), { alt: '', src: URL.createObjectURL(new Blob([data], { type })) })));
    for (const img of old) URL.revokeObjectURL(img.src);
  }
  const ornaments = createPicker('ornaments', poetryOrnament.CHOICES, () => { saveLook(); show(true); });
  for (const [kind, { shown }] of ornaments) {
    if (kind !== 'none') showPictures(shown, [0, 1, 2].map(n => ({ data: poetryOrnament.drawNumbered(kind, n, crc32), type: 'image/png' })));
  }
  function showLook(look) {
    (ornaments.get(look.ornaments) || ornaments.get(DEFAULTS.ornaments)).input.checked = true;
    for (const id of CHECKS) $(id).checked = look[id];
    for (const id of [...NUMBERS, ...Object.keys(LISTS)]) {
      $(id).value = String(look[id]);
      if (!$(id).value) $(id).value = String(DEFAULTS[id]);
    }
  }
  const look = () => ({
    ...Object.fromEntries(NUMBERS.map(id => [id, +$(id).value])), ...Object.fromEntries(CHECKS.map(id => [id, $(id).checked])),
    ...Object.fromEntries(Object.keys(LISTS).map(id => [id, $(id).value])),
    ornaments: [...ornaments].find(([, { input }]) => input.checked)[0], cover: design, screen: screen(),
  });
  const screen = () => READERS[$('reader').value].screen;
  let design = DEFAULTS.cover;   // the drawn cover that was chosen last
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* no storage */ }
  if (!('variants' in saved)) delete saved.poets;   // from when it was on without being chosen
  if (saved.cover in poetryCover.CHOICES) design = saved.cover;
  showLook({ ...DEFAULTS, ...saved });
  // the plugin's page links here with the reader it is on
  const linked = findReader(new URLSearchParams(location.search).get('reader'));
  if (linked) $('reader').value = linked;
  function saveLook() {
    try { localStorage.setItem(STORE, JSON.stringify(look())); } catch (e) { /* no storage */ }
  }
  if (linked) saveLook();

  // ---- the cover ----------------------------------------------------------------------

  const ORIGINAL = 'original';
  let cover = design;     // the choice: ORIGINAL or a drawn one
  let original = null;    // the cover of the open book, for the reader
  let covering = 0, covered = '';   // the latest drawing of the covers, and what they show
  const covers = createPicker('covers', { [ORIGINAL]: 'Original', ...poetryCover.CHOICES }, (value) => {
    cover = value;
    if (value !== ORIGINAL) design = value;
    saveLook();
    current = null;   // shows it large
    show();
  });
  // The book's own cover, made to fit the reader; as it is if the browser cannot show it.
  async function fitOriginal() {
    const from = book, fitted = from.picture && (await fitPicture(from.picture, screen(), crc32) || from.picture);
    if (book === from) original = fitted;
  }
  // Draws those that changed, as pictures to choose from.
  async function showCovers() {
    const [width, height] = screen();
    $('screen').style.aspectRatio = `${width} / ${height}`;
    for (const [value, { label, input, shown }] of covers) {
      label.hidden = value === ORIGINAL && !original;
      input.checked = value === cover;
      shown.style.aspectRatio = `${width} / ${height}`;
    }
    const { cover: _, ...rest } = look(), now = JSON.stringify([book.id, bookTitle(), $('subtitle').value, $('author').value, rest, chosen().map(p => [p.at, p.title, p.keep])]);
    if (now === covered || !chosen().length) return;
    covered = now;
    const mine = ++covering, pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    await pause(150);   // for more typing, as this makes the whole book
    if (mine !== covering) return;
    const { coverAs } = make();
    const order = [...covers.keys()].filter(v => v !== ORIGINAL || original).sort((a, b) => (b === cover) - (a === cover));
    for (const value of order) {
      showPictures(covers.get(value).shown, [value === ORIGINAL ? original : { data: coverAs(value), type: 'image/png' }]);
      if (!current) showCover();
      await pause(0);   // each takes a moment
      if (mine !== covering) return;
    }
  }
  function showCover() {
    const small = covers.get(cover).shown.firstChild;
    if (small) $('screen').replaceChildren(Object.assign(new Image(), { alt: 'Cover', src: small.src }));
  }

  // ---- the new book -------------------------------------------------------------------

  const chosen = () => pieces.filter(p => p.on);
  const poemOf = (p) => ({ title: p.title, author: $('author').value.trim(), lines: p.lines, original: p.keep ? p.original : undefined });
  const bookTitle = () => $('title').value.trim() || (chosen().length === 1 ? chosen()[0].title : 'Poems');
  const make = () => typeset({ title: bookTitle(), subtitle: $('subtitle').value, poems: chosen().map(poemOf), options: look(), source: book.metadata(bookTitle(), $('subtitle').value.trim(), $('author').value.trim()), picture: cover === ORIGINAL ? original : undefined });

  // ---- preview ------------------------------------------------------------------------

  const paper = document.createElement('div'), sheet = paper.attachShadow({ mode: 'open' });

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
    showCovers();
    $('keep').disabled = !current;
    $('keep').checked = !!current?.keep;
    if (current?.keep) {
      if ($('screen').firstChild !== current.frame) $('screen').replaceChildren(current.frame ||= originalFrame(current.original));
    } else if (current) {
      const { css, html } = preview(poemOf(current), look(), Math.max(0, chosen().indexOf(current)));
      // the reader adds half a line below a stanza, unless its Extra Paragraph Spacing is off
      sheet.innerHTML = `<style>:host { display: block; padding: 16px 14px; font: 17px/1.35 Georgia, serif; } ${css} p.end, p.prose { padding-bottom: 0.65em; } .ornament img { mix-blend-mode: multiply; }</style>${html}`;
      $('screen').replaceChildren(paper);
    } else if (list.length) {
      showCover();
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
  $('title').oninput = $('subtitle').oninput = $('author').oninput = () => show(true);
  for (const id of [...NUMBERS, ...CHECKS, ...Object.keys(LISTS)]) {
    $(id).onchange = async () => {
      saveLook();
      if (id === 'reader' && book) await fitOriginal();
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
      book = { ...next, id: ++opened };
      await fitOriginal();
      cover = original ? ORIGINAL : design;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      $('mode').replaceChildren(...Object.entries(MODES).map(([value, label]) => new Option(label, value)));
      $('title').value = book.title;
      $('subtitle').value = book.subtitle;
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

  $('download').onclick = async () => {
    try {
      const a = document.createElement('a'), name = fileName(bookTitle());
      a.href = URL.createObjectURL(new Blob([await make().pack()], { type: 'application/epub+zip' }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Downloaded ${name}.`);
    } catch (e) {
      say(`Could not make the book: ${e.message}`, true);
    }
  };
})();
