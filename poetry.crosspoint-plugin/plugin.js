// Poetry's card on the reader's Plugins page: find poems on PoetryDB or paste
// your own, and save them to /Poetry as one typeset EPUB (see epub.js). Also
// keeps a book of random poems and the favorites (see library.js).
CrossPoint.registerPlugin(async (container, api) => {
  'use strict';
  const DB = 'https://poetrydb.org/';
  const FOLDER = 'Poetry';
  const FORMATTER = 'https://simson.io/poetry.crosspoint-plugin/formatter/';   // a web page of its own
  const MAX_ROWS = 200;

  container.innerHTML = `
    <style>
      .poetry label { display: block; margin: 12px 0 4px; color: var(--label-color); }
      .poetry input, .poetry select, .poetry textarea { width: 100%; box-sizing: border-box; padding: 8px 12px; border: 1px solid var(--control-border); border-radius: 6px; background-color: var(--card-bg); color: var(--font-color); font: inherit; }
      .poetry textarea { min-height: 11em; white-space: pre; overflow-x: auto; }
      .poetry .bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
      .poetry .bar > select { flex: 0 1 9em; width: auto; }
      .poetry .bar > input { flex: 1 1 12em; width: auto; min-width: 0; }
      .poetry .fields { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
      .poetry .fields > label { flex: 1 1 10em; margin: 0; }
      .poetry .fields input, .poetry .fields select { display: block; margin-top: 4px; }
      .poetry ul, .poetry ol { margin: 0; padding: 0; list-style: none; }
      .poetry .found, .poetry .book { max-height: 20em; overflow-y: auto; }
      .poetry li { display: flex; align-items: center; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--border-color); }
      .poetry li > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
      .poetry small, .poetry-msg { color: var(--muted-color); }
      .poetry-msg.bad { color: var(--danger-color); }
      .poetry li pre { margin: 4px 0; font: inherit; white-space: pre-wrap; }
      .poetry li details { margin: 0; }
      .poetry .heart { border: 0; padding: 4px; background: none; color: var(--muted-color); font-size: 1.3em; line-height: 1; cursor: pointer; }
      .poetry .heart.on { color: var(--accent-color, var(--font-color)); }
      .poetry li.top { align-items: flex-start; }
      .poetry h3 { margin: 24px 0 8px; }
      .poetry [hidden] { display: none; }
      .poetry .tabs { display: flex; flex-wrap: wrap; margin: 12px 0 16px; border-bottom: 1px solid var(--border-color); }
      .poetry .tabs button { margin: 0 0 -1px; padding: 10px 8px; border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: none; box-shadow: none; color: var(--muted-color); font: inherit; font-weight: 600; cursor: pointer; }
      .poetry .tabs button[aria-selected="true"] { border-bottom-color: var(--accent-color, var(--font-color)); color: var(--font-color); }
      .poetry .tabs.small button { padding: 6px 8px; font-weight: normal; }
      .poetry .note { margin-top: 24px; padding: 0 12px 12px; border: 1px solid var(--border-color); border-radius: 6px; }
      .poetry summary { cursor: pointer; }
      .poetry .covers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; max-width: 760px; margin: 12px 0; padding: 0; border: 0; }
      .poetry .covers legend { margin-bottom: 8px; padding: 0; color: var(--label-color); }
      .poetry .covers label { position: relative; margin: 0; cursor: pointer; text-align: center; }
      .poetry .covers input { position: absolute; opacity: 0; width: 1px; height: 1px; }
      .poetry .covers .shown { display: flex; flex-direction: column; justify-content: center; box-sizing: border-box; aspect-ratio: var(--screen, 3 / 5); margin-bottom: 6px; overflow: hidden; border: 1px solid var(--control-border); border-radius: 4px; background: #fff; }
      .poetry .ornaments .shown { aspect-ratio: 4 / 3; }
      .poetry .covers img { display: block; max-width: 100%; }
      .poetry .covers input:checked + .shown { outline: 3px solid var(--accent-color, var(--font-color)); outline-offset: 2px; }
      .poetry .covers input:focus-visible + .shown { box-shadow: 0 0 0 8px var(--control-border); }
      .poetry .covers input:checked ~ .name { color: var(--font-color); font-weight: 600; }
      .poetry .ornaments { grid-template-columns: repeat(5, minmax(0, 1fr)); margin-top: 24px; }
      .poetry .ornaments .shown { padding: 8px 10px; }
      .poetry .ornaments .shown img { margin: 5px auto; }
      .poetry .covers:disabled { opacity: 0.6; }
      @media (max-width: 520px) { .poetry .ornaments { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      @media (max-width: 520px) { .poetry .covers:not(.ornaments) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    </style>
    <div class="poetry">
      <h2>Poetry</h2>
      <div class="tabs" role="tablist" aria-label="Poetry">
        <button type="button" role="tab" data-tab="random">Random</button>
        <button type="button" role="tab" data-tab="favorites">Favorites</button>
        <button type="button" role="tab" data-tab="make">Make a book</button>
      </div>

      <div data-id="random" role="tabpanel" aria-label="Random poems">
        <p>Puts a book of random poems from PoetryDB on the reader, to read offline as “Random Poems”. Getting new poems replaces it. Favorites are kept.</p>
        <form data-id="random-form">
          <div class="fields">
            <label>Number of poems<input data-id="count" type="number" min="1" max="100" value="30" required></label>
            <label>Max. lines per poem<input data-id="length" type="number" min="1" max="1000" value="250" required></label>
          </div>
          <div class="bar"><button class="action-btn" type="submit" data-id="refresh" disabled>Get new poems</button></div>
        </form>
        <p class="poetry-msg" data-id="random-status" role="status">Reading your bookmarks…</p>
      </div>

      <div data-id="favorites" role="tabpanel" aria-label="Favorites" hidden>
        <p>To make a poem a favorite, bookmark it while reading a book made here. Your favorites are on the reader as “Favorite Poems”.</p>
        <div data-id="hold" hidden>
          <p data-id="hold-text"></p>
          <button class="folder-action-btn" type="button" data-id="hold-switch"></button>
        </div>
        <div class="bar" data-id="library-tools" hidden>
          <select data-id="order" aria-label="Sort by"><option value="new">Newest first</option><option value="author">By poet</option><option value="title">By title</option></select>
          <input data-id="filter" type="search" placeholder="Find a favorite" aria-label="Find a favorite">
        </div>
        <p class="poetry-msg" data-id="library-status" role="status"></p>
        <ul class="found" data-id="library"></ul>
      </div>

      <div data-id="make" role="tabpanel" aria-label="Make a book" hidden>
        <h3>1. Add poems</h3>
        <div class="tabs small" role="tablist" aria-label="Add poems">
          <button type="button" role="tab" data-tab="search">Search</button>
          <button type="button" role="tab" data-tab="own">Type or paste</button>
        </div>
        <div data-id="search" role="tabpanel" aria-label="Search">
          <form class="bar" data-id="search-form">
            <select data-id="field" aria-label="Search in">
              <option value="author">Poet</option><option value="title">Title</option><option value="lines">Words</option>
            </select>
            <input data-id="query" type="search" placeholder="Emily Dickinson" aria-label="Search for" list="poetry-poets">
            <datalist id="poetry-poets"></datalist>
            <button class="action-btn" type="submit">Search</button>
            <button class="folder-action-btn" type="button" data-id="suggest">Suggest 10</button>
          </form>
          <p class="poetry-msg" data-id="found-status" role="status">Searches PoetryDB, a free collection of mostly older poetry in English.</p>
          <ul class="found" data-id="found"></ul>
        </div>
        <div data-id="own" role="tabpanel" aria-label="Type or paste" hidden>
          <div class="fields">
            <label>Title<input data-id="own-title"></label>
            <label>Poet<input data-id="own-author"></label>
          </div>
          <label for="poetry-own-text">Poem (a blank line between stanzas, spaces for indents)</label>
          <textarea id="poetry-own-text" data-id="own-text" wrap="off"></textarea>
          <div class="bar"><button class="action-btn" type="button" data-id="own-add">Add to the book</button></div>
          <p class="poetry-msg" data-id="own-status" role="status"></p>
        </div>

        <h3>2. Save your book</h3>
        <p class="poetry-msg" data-id="book-count"></p>
        <div data-id="book-tools" hidden>
          <ol class="book" data-id="book"></ol>
          <div class="bar">
            <button class="folder-action-btn" type="button" data-id="shuffle">Shuffle</button>
            <button class="folder-action-btn" type="button" data-id="clear">Remove all</button>
          </div>
          <label for="poetry-book-title">Book title</label>
          <input id="poetry-book-title" data-id="book-title" placeholder="Poems">
          <label for="poetry-book-subtitle">Subtitle</label>
          <input id="poetry-book-subtitle" data-id="book-subtitle" placeholder="Optional">
          <fieldset class="covers" data-id="covers"><legend>Cover</legend></fieldset>
          <div class="bar">
            <button class="action-btn" type="button" data-id="save">Save to the reader</button>
          </div>
        </div>
        <p class="poetry-msg" data-id="status" role="status"></p>
        <p>Have an EPUB of poems that looks bad on the reader? The <a data-id="formatter" href="${FORMATTER}" target="_blank" rel="noopener">Poetry Formatter</a> website sets it anew.</p>
      </div>

      <fieldset class="covers ornaments" data-id="ornaments" disabled><legend>Small ornament after each poem</legend></fieldset>
      <label for="poetry-variants">Different ornaments in a book (fewer make a smaller file)</label>
      <select id="poetry-variants" data-id="variants" disabled>
        <option value="0">One for each poem</option><option value="20">Up to 20</option><option value="10">Up to 10</option><option value="5">Up to 5</option><option value="3">Up to 3</option><option value="1">Only one</option>
      </select>
      <p class="poetry-msg" data-id="ornaments-status" role="status"></p>

      <div class="note" data-id="align" hidden>
        <p><strong data-id="align-title"></strong><br><span data-id="align-text"></span></p>
        <button class="folder-action-btn" type="button" data-id="align-switch"></button>
      </div>
      <p class="poetry-msg" data-id="settings-status" role="status"></p>
    </div>`;
  const $ = (id) => container.querySelector(`[data-id="${id}"]`);
  const say = (id, text, bad = false) => { $(id).textContent = text; $(id).classList.toggle('bad', bad); };

  // Shows the panel of a tab and hides those of its neighbors.
  function openTab(tab) {
    for (const t of tab.parentElement.children) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      $(t.dataset.tab).hidden = !on;
    }
  }
  for (const list of container.querySelectorAll('.tabs')) {
    const tabs = [...list.children];
    list.onclick = (e) => { if (tabs.includes(e.target)) openTab(e.target); };
    list.onkeydown = (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], at = tabs.indexOf(e.target);
      if (!step || at < 0) return;
      e.preventDefault();
      const next = tabs[(at + step + tabs.length) % tabs.length];
      openTab(next);
      next.focus();
    };
  }
  for (const list of container.querySelectorAll('.tabs')) openTab(list.firstElementChild);

  const load = (file, name) => new Promise((resolve, reject) => {
    if (window[name]) return resolve(window[name]);
    const s = document.createElement('script');
    s.src = api.pluginFile(file);
    s.onload = () => resolve(window[name]);
    s.onerror = () => reject(new Error(`could not load ${file}`));
    document.body.appendChild(s);
  });
  const { CHOICES: COVERS, READERS, findReader } = await load('cover.js', 'poetryCover');
  await load('frame.js', 'poetryFrame');
  const { CHOICES, drawNumbered } = await load('ornament.js', 'poetryOrnament');
  const { typeset, tidy, fileName, stanzas, unzip, crc32, DEFAULTS, PROSE } = await load('epub.js', 'PoetryEpub');
  const { createLibrary } = await load('library.js', 'PoetryLibrary');
  // Covers are drawn for the screen of this reader, and the formatter is told which one it is.
  let reader;
  try { reader = findReader((await (await fetch('/api/status')).json()).device); } catch (e) { /* as for most readers */ }
  const { screen } = reader ? READERS[reader] : DEFAULTS;
  if (reader) $('formatter').href = `${FORMATTER}?reader=${reader}`;
  const library = createLibrary({ typeset, unzip, tidy, writeFile: api.writeFile, ornament: DEFAULTS.ornaments, screen, PROSE });

  // Fills a fieldset with pictures to choose from. Returns a map of {input, show} by value,
  // where show takes the PNGs for its picture.
  function createPicker(id, choices) {
    return new Map(Object.entries(choices).map(([value, name]) => {
      const label = document.createElement('label'), input = document.createElement('input'), shown = document.createElement('span'), text = document.createElement('span');
      Object.assign(input, { type: 'radio', name: `poetry-${id}`, value });
      shown.className = 'shown';
      text.className = 'name';
      text.textContent = name;
      label.append(input, shown, text);
      $(id).append(label);
      const show = (pictures) => {
        const old = [...shown.children];
        shown.replaceChildren(...pictures.map(png => Object.assign(new Image(), { alt: '', src: URL.createObjectURL(new Blob([png], { type: 'image/png' })) })));
        for (const img of old) URL.revokeObjectURL(img.src);
      };
      return [value, { input, show }];
    }));
  }
  const picked = (id) => $(id).querySelector('input:checked').value;
  const ornaments = createPicker('ornaments', CHOICES);
  for (const [kind, { show }] of ornaments) if (kind !== 'none') show([0, 1, 2].map(n => drawNumbered(kind, n, crc32)));

  // ---- PoetryDB -----------------------------------------------------------------

  // Straight from the browser when it is online, else through the reader (which
  // refuses large answers). "Nothing found" is an object, not a list.
  async function query(path) {
    let text;
    try {
      const r = await fetch(DB + path);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      text = await r.text();
    } catch (e) {
      const r = await api.relay('GET', DB + path, {}, '');
      if (r.status !== 200) throw new Error(`PoetryDB answered HTTP ${r.status}`);
      text = r.body;
    }
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : [];
  }
  // ";" and "/" separate the parts of a PoetryDB request, even when encoded: search for the text before one.
  const term = (s) => encodeURIComponent(s.split(/[;/]/)[0].trim());

  async function loadPoem(p) {
    const found = await query(`author,title/${term(p.author)};${term(p.title)}/title,author,lines,linecount`);
    const same = found.filter(q => q.title === p.title && q.author === p.author);
    const poem = same.find(q => q.linecount === p.linecount) || same[0];
    if (!poem) throw new Error('PoetryDB did not return it');
    return poem;
  }

  // Up to count random poems. Some on PoetryDB are as long as a book, too large for the
  // reader to relay, so this looks at the lengths first and gets only those that fit.
  async function drawPoems(count, maxLines, drawn) {
    const wanted = (await query('random/200/title,author,linecount')).filter(p => +p.linecount <= maxLines).slice(0, count);
    const poems = [];
    let failed = null;
    await Promise.all(Array.from({ length: 4 }, async () => {   // a few at a time
      for (let p; (p = wanted.shift());) {
        try { poems.push(await loadPoem(p)); drawn(); } catch (e) { failed = e; }
      }
    }));
    if (!poems.length && failed) throw failed;
    return poems;
  }

  // ---- random poems and favorites ------------------------------------------------

  // A line of text and, when opened, the poem.
  function poemDetails(p, note) {
    const details = document.createElement('details'), summary = document.createElement('summary'), small = document.createElement('small');
    small.textContent = ' ' + note;
    summary.append(p.title, small);
    details.append(summary);
    details.ontoggle = () => {
      if (details.children.length > 1) return;
      const pre = document.createElement('pre');
      pre.textContent = p.lines.join('\n');
      details.append(pre);
    };
    return details;
  }

  let busy = 0;
  // Does something with the library, then shows it.
  async function withLibrary(id, message, work) {
    busy++;
    $('refresh').disabled = $('ornaments').disabled = $('variants').disabled = true;
    say(id, message);
    let failed = '';
    try {
      const { problems } = await work();
      if (problems.length) failed = `Could not read ${problems.join('; ')}`;
    } catch (e) {
      failed = `That did not work: ${e.message}`;
    }
    if (--busy) return;
    $('refresh').disabled = $('ornaments').disabled = $('variants').disabled = false;
    showLibrary();
    if (failed) say(id, failed, true);
  }

  let settingsShown = false;
  function showLibrary() {
    const { settings } = library;
    if (settings && !settingsShown) {   // once, to keep what is typed later
      $('count').value = settings.count;
      $('length').value = settings.maxLines;
    }
    settingsShown = true;
    ornaments.get(library.look.ornaments).input.checked = true;
    $('variants').value = String(library.look.variants);
    say('ornaments-status', 'For your favorites and the books you make from now on.');
    const all = library.poems(), words = $('filter').value.trim().toLowerCase();
    const at = library.random && new Date(library.random.at).toLocaleDateString();
    say('random-status', library.random
      ? `On the reader: ${library.random.count} poem${library.random.count === 1 ? '' : 's'} in “Random Poems”, from ${at}.`
      : 'No random poems on the reader yet.');

    const by = {
      new: (a, b) => b.since - a.since,
      author: (a, b) => a.author.localeCompare(b.author), title: (a, b) => a.title.localeCompare(b.title),
    }[$('order').value];
    const shown = all.filter(p => !words || `${p.title}\n${p.author}\n${p.lines}`.toLowerCase().includes(words)).sort(by);
    container.querySelector('[data-tab="favorites"]').textContent = all.length ? `Favorites (${all.length})` : 'Favorites';
    $('library-tools').hidden = !all.length;
    say('library-status', !all.length ? 'No favorites yet. Bookmarks you add on the reader show up here the next time you open this page.'
      : !shown.length ? 'Nothing matches.' : words ? `${shown.length} of ${all.length}.` : '');
    $('library').replaceChildren(...shown.map(p => {
      const li = document.createElement('li'), text = document.createElement('span'), heart = document.createElement('button');
      li.className = 'top';
      text.append(poemDetails(p, p.author));
      heart.type = 'button';
      heart.className = 'heart on';
      heart.textContent = '♥';
      heart.setAttribute('aria-label', `Remove ${p.title} from the favorites`);
      heart.onclick = () => withLibrary('library-status', 'Saving…', () => library.setFavorite(p, false));
      li.append(text, heart);
      return li;
    }));
  }

  $('ornaments').onchange = $('variants').onchange = () => {
    const kind = picked('ornaments'), variants = +$('variants').value;
    withLibrary('ornaments-status', 'Saving…', () => library.setOrnaments(kind, variants)).then(showCovers);
  };
  $('order').onchange = showLibrary;
  $('filter').oninput = showLibrary;
  $('random-form').onsubmit = (e) => {
    e.preventDefault();
    if ($('refresh').disabled) return;
    const count = +$('count').value, maxLines = +$('length').value;
    let n = 0;
    withLibrary('random-status', 'Getting new poems…', () => library.refresh({
      count, maxLines, draw: (wanted) => drawPoems(wanted, maxLines, () => say('random-status', `Getting new poems… ${++n}`)),
    }));
  };
  // ---- lists ----------------------------------------------------------------------

  let results = [];
  let searches = 0;     // only the latest search may show its results
  const book = [];      // {title, author, lines}

  function row(p, note, label, action) {
    const li = document.createElement('li'), text = document.createElement('span'), small = document.createElement('small');
    const b = document.createElement('button');
    text.append(p.title, document.createElement('br'), small);
    small.textContent = [p.author, note].filter(Boolean).join(' · ');
    b.type = 'button';
    b.className = 'folder-action-btn';
    b.textContent = label;
    b.setAttribute('aria-label', `${label} ${p.title}`);
    b.onclick = () => action(b);
    li.append(text, b);
    return li;
  }

  function showBook() {
    $('book').replaceChildren(...book.map((p, i) => row(p, '', 'Remove', () => { book.splice(i, 1); showBook(); })));
    $('book-count').textContent = !book.length ? 'The poems you add appear here.' : book.length > 1 ? `${book.length} poems, in this order.` : '1 poem.';
    $('book-tools').hidden = !book.length;
    $('shuffle').hidden = book.length < 2;
    showCovers();
  }

  // ---- the cover: all of them, drawn for this book, to choose from --------------------

  const covers = createPicker('covers', COVERS);
  covers.get(DEFAULTS.cover).input.checked = true;
  $('covers').style.setProperty('--screen', screen.join(' / '));
  const bookTitle = () => $('book-title').value.trim() || (book.length === 1 ? book[0].title : 'Poems');
  const makeBook = () => typeset({
    title: bookTitle(), subtitle: $('book-subtitle').value, poems: book, options: { ...library.look, cover: picked('covers') },
  });

  let covering = 0;   // only the latest call may draw
  async function showCovers() {
    const mine = ++covering, pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    await pause(300);   // for more typing
    if (mine !== covering || !book.length) return;
    const { coverAs } = makeBook();
    for (const [value, { show }] of covers) {
      await pause(0);   // each takes a moment
      if (mine !== covering) return;
      show([coverAs(value)]);
    }
  }
  $('book-title').oninput = $('book-subtitle').oninput = showCovers;

  function showResults() {
    $('found').replaceChildren(...results.slice(0, MAX_ROWS).map(p => row(p, `${p.linecount} lines`, 'Add', async (b) => {
      b.disabled = true;
      try {
        book.push(await loadPoem(p));
        b.textContent = 'Added';
        showBook();
      } catch (e) {
        b.disabled = false;
        say('found-status', `Could not get “${p.title}”: ${e.message}`, true);
      }
    })));
  }

  async function search(path) {
    const mine = ++searches;
    say('found-status', 'Searching…');
    try {
      const found = await query(path + '/title,author,linecount');
      if (mine !== searches) return;
      results = found;
      say('found-status', !found.length ? 'No poems found.' : found.length > MAX_ROWS
        ? `${found.length} poems, showing the first ${MAX_ROWS}.` : `${found.length} poem${found.length > 1 ? 's' : ''}.`);
      showResults();
    } catch (e) {
      if (mine === searches) say('found-status', `Search failed: ${e.message}`, true);
    }
  }

  $('search-form').onsubmit = (e) => {
    e.preventDefault();
    const q = term($('query').value);
    if (q) search(`${$('field').value}/${q}`);
  };
  $('field').onchange = () => {
    const f = $('field').value;
    $('query').placeholder = { author: 'Emily Dickinson', title: 'Ozymandias', lines: 'daffodils' }[f];
    f === 'author' ? $('query').setAttribute('list', 'poetry-poets') : $('query').removeAttribute('list');
  };
  $('suggest').onclick = () => search('random/10');

  $('own-add').onclick = () => {
    const lines = $('own-text').value;
    if (!stanzas(lines).length) { say('own-status', 'Type or paste the poem first.', true); return; }
    const title = $('own-title').value.trim() || 'Untitled';
    book.push({ title, author: $('own-author').value.trim(), lines });
    for (const id of ['own-title', 'own-author', 'own-text']) $(id).value = '';
    say('own-status', `Added “${title}” to your book below.`);
    showBook();
  };

  $('shuffle').onclick = () => {
    for (let i = book.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [book[i], book[j]] = [book[j], book[i]];
    }
    showBook();
  };
  $('clear').onclick = () => {
    if (book.length > 1 && !confirm(`Remove all ${book.length} poems from the list?`)) return;
    book.length = 0;
    showBook();
  };

  // ---- saving -----------------------------------------------------------------------

  $('save').onclick = async () => {
    const name = fileName(bookTitle());
    $('save').disabled = true;
    say('status', 'Saving…');
    try {
      const { value } = await library.saveBook(name, await makeBook().pack(), () => confirm(`Replace /${FOLDER}/${name}? Its favorites are kept.`));
      say('status', value ? `Saved. On the reader, it is in the Library and in the ${FOLDER} folder, as ${name}.` : 'Not saved.');
    } catch (e) {
      say('status', `Could not save: ${e.message}`, true);
    }
    $('save').disabled = false;
  };

  // ---- settings of the reader ---------------------------------------------------------

  async function change(key, value, show) {
    say('settings-status', '');
    try {
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
      if (!r.ok) throw new Error(await r.text());
      show(value);
    } catch (e) {
      say('settings-status', `Could not change the setting: ${e.message}`, true);
    }
  }

  // The reader's alignment setting overrules a book's, unless it is Book's Style.
  // Any other choice than these two does not stretch lines, and is left alone.
  const JUSTIFY = 0, BOOKS_STYLE = 4;
  function showAlign(value) {
    const stretched = value === JUSTIFY;
    $('align').hidden = !stretched && value !== BOOKS_STYLE;
    $('align-title').textContent = stretched ? 'Long lines will look stretched' : 'Lines are not stretched';
    $('align-text').textContent = stretched
      ? 'Your reader adds space between words to fill each line (“Justify”). Books made here ask it not to, but its Paragraph Alignment setting overrules them. “Book\'s Style” lets each book decide. This affects all your books, and you can switch back here.'
      : 'Your reader\'s Paragraph Alignment is “Book\'s Style”, so each book decides how its text is aligned. This affects all your books.';
    $('align-switch').textContent = stretched ? 'Switch to Book\'s Style' : 'Switch back to Justify';
    $('align-switch').onclick = () => change('paragraphAlignment', stretched ? BOOKS_STYLE : JUSTIFY, showAlign);
  }

  // What holding Select did before is known only until the page is closed.
  const BOOKMARK = 2;
  let heldBefore = null;
  function showHold(value) {
    const on = value === BOOKMARK;
    $('hold').hidden = on && heldBefore === null;
    $('hold-text').textContent = on
      ? 'Holding Select now sets a bookmark, in all your books.'
      : 'Holding Select can set a bookmark, which is quicker than the menu. It replaces what holding Select does now, in all your books.';
    $('hold-switch').textContent = on ? 'Undo' : 'Bookmark by holding Select';
    $('hold-switch').onclick = () => {
      if (!on) heldBefore = value;
      change('longPressMenuFunction', on ? heldBefore : BOOKMARK, showHold);
    };
  }

  showBook();
  withLibrary('random-status', 'Reading your bookmarks…', library.sync);
  try {
    const list = await (await fetch('/api/settings?keys=paragraphAlignment,longPressMenuFunction')).json();
    for (const { key, value } of list) {
      if (key === 'paragraphAlignment') showAlign(value);
      if (key === 'longPressMenuFunction') showHold(value);
    }
  } catch (e) { /* only a hint */ }
  try {
    const { authors } = await (await fetch(DB + 'author')).json();
    container.querySelector('datalist').append(...authors.map(a => new Option(a)));
  } catch (e) { /* only suggestions */ }
});
