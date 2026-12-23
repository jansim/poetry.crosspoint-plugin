// Poetry's card on the reader's Plugins page: find poems on PoetryDB, take
// them out of an EPUB (see import.js) or paste your own, and save them to /Poetry
// as one typeset EPUB (see epub.js). Also keeps a book of random poems and the favorites
// (see library.js).
CrossPoint.registerPlugin(async (container, api) => {
  'use strict';
  const DB = 'https://poetrydb.org/';
  const FOLDER = 'Poetry';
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
      .poetry li > input { width: auto; flex: none; align-self: flex-start; margin-top: 6px; }
      .poetry li pre { margin: 4px 0; font: inherit; white-space: pre-wrap; }
      .poetry li details { margin: 0; }
      .poetry .drop { margin: 12px 0; padding: 4px 12px; border: 2px dashed var(--border-color); border-radius: 6px; }
      .poetry .drop.over { border-color: var(--font-color); }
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
    </style>
    <div class="poetry">
      <h2>Poetry</h2>
      <div class="tabs" role="tablist" aria-label="Poetry">
        <button type="button" role="tab" data-tab="random">Random</button>
        <button type="button" role="tab" data-tab="favorites">Favorites</button>
        <button type="button" role="tab" data-tab="make">Make a book</button>
      </div>

      <div data-id="random" role="tabpanel" aria-label="Random poems">
        <p>Puts a book called “Random Poems” on the reader, to read offline. Getting new poems replaces it. Favorites are kept.</p>
        <form data-id="random-form">
          <div class="fields">
            <label>Number of poems<input data-id="count" type="number" min="1" max="100" value="30" required></label>
            <label>Max. lines per poem<input data-id="length" type="number" min="1" max="1000" value="250" required></label>
            <label>Taken from<select data-id="source"></select></label>
          </div>
          <div class="bar"><button class="action-btn" type="submit" data-id="refresh" disabled>Get new poems</button></div>
        </form>
        <div data-id="random-epub" hidden></div>
        <p class="poetry-msg" data-id="random-status" role="status">Reading your bookmarks…</p>
      </div>

      <div data-id="favorites" role="tabpanel" aria-label="Favorites" hidden>
        <p>To make a poem a favorite, bookmark it while reading a book made here. Your favorites are on the reader as “Favorite Poems”.</p>
        <div data-id="hold" hidden>
          <p>A quicker way to bookmark is to hold Select. This would apply to all books.</p>
          <button class="folder-action-btn" type="button" data-id="hold-fix">Bookmark by holding Select</button>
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
          <button type="button" role="tab" data-tab="make-epub">From an EPUB</button>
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
        <div data-id="make-epub" role="tabpanel" aria-label="From an EPUB" hidden></div>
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
          <div class="bar">
            <button class="action-btn" type="button" data-id="save">Save to the reader</button>
          </div>
        </div>
        <p class="poetry-msg" data-id="status" role="status"></p>
      </div>

      <div class="drop" data-id="drop">
        <label for="poetry-file">Choose an EPUB of poems, or drop it here. The file itself is not changed.</label>
        <input id="poetry-file" data-id="file" type="file" accept=".epub,application/epub+zip">
        <p class="poetry-msg" data-id="import-status" role="status"></p>
        <div data-id="import" hidden>
          <div class="fields">
            <label>Divide the book by<select data-id="import-mode"></select></label>
            <label>Poet<input data-id="import-author"></label>
          </div>
          <div class="bar">
            <button class="folder-action-btn" type="button" data-id="import-all">Tick all</button>
            <button class="folder-action-btn" type="button" data-id="import-none">Untick all</button>
          </div>
          <ul class="found" data-id="import-list"></ul>
          <div class="bar"><button class="action-btn" type="button" data-id="import-use"></button></div>
        </div>
      </div>

      <div class="note" data-id="align" hidden>
        <p>The reader is set to justify paragraphs, which stretches lines of verse that are too long for the screen. This setting applies to all books.</p>
        <button class="folder-action-btn" type="button" data-id="align-fix">Use each book's own alignment</button>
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
    placeEpub();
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
  let imported = null;   // the open EPUB
  let found = [];        // its poems: {poem, tick, li}
  // Both the random poems and a new book can take poems out of an EPUB, with the same box.
  const forRandom = () => !$('random').hidden;
  const OTHER = '\n';   // the choice "Another EPUB…", which no title can be
  function placeEpub() {
    const picking = $('source').value === OTHER;
    $('random-epub').hidden = !picking;
    $(forRandom() ? 'random-epub' : 'make-epub').append($('drop'));
    $('refresh').hidden = picking;
    countTicks();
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
  await load('cover.js', 'poetryCover');
  const { typeset, tidy, fileName, stanzas } = await load('epub.js', 'PoetryEpub');
  const { readEpub, unzip, MODES } = await load('import.js', 'PoetryImport');
  const { createLibrary } = await load('library.js', 'PoetryLibrary');
  const library = createLibrary({ typeset, unzip, tidy, writeFile: api.writeFile });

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
    $('refresh').disabled = $('source').disabled = true;
    say(id, message);
    let failed = '';
    try {
      const { problems } = await work();
      if (problems.length) failed = `Could not read ${problems.join('; ')}`;
    } catch (e) {
      failed = `That did not work: ${e.message}`;
    }
    if (--busy) return;
    $('refresh').disabled = $('source').disabled = false;
    showLibrary();
    if (failed) say(id, failed, true);
  }

  function showSource() {
    const { source } = library;
    $('source').replaceChildren(new Option('PoetryDB', ''), ...(source ? [new Option(source, source, true, true)] : []),
      new Option(source ? 'Another EPUB…' : 'An EPUB of yours…', OTHER));
    placeEpub();
  }

  let settingsShown = false;
  function showLibrary() {
    const { settings } = library;
    if (settings && !settingsShown) {   // once, to keep what is typed later
      $('count').value = settings.count;
      $('length').value = settings.maxLines;
    }
    settingsShown = true;
    const all = library.poems(), words = $('filter').value.trim().toLowerCase();
    const at = library.random && new Date(library.random.at).toLocaleDateString();
    say('random-status', library.random
      ? `On the reader: ${library.random.count} poem${library.random.count === 1 ? '' : 's'} in “Random Poems”, from ${at}.`
      : 'No random poems on the reader yet.');
    if ($('source').value !== OTHER) showSource();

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

  $('order').onchange = showLibrary;
  $('filter').oninput = showLibrary;
  $('random-form').onsubmit = (e) => {
    e.preventDefault();
    if ($('refresh').disabled || $('refresh').hidden) return;
    const count = +$('count').value, maxLines = +$('length').value;
    let n = 0;
    withLibrary('random-status', 'Getting new poems…', () => library.refresh({
      count, maxLines, draw: (wanted) => drawPoems(wanted, maxLines, () => say('random-status', `Getting new poems… ${++n}`)),
    }));
  };
  $('source').onchange = () => {
    placeEpub();
    const source = $('source').value;
    if (source !== OTHER && source !== library.source) withLibrary('random-status', 'Saving…', () => library.chooseSource(source));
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
  }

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

  // ---- poems from an EPUB -------------------------------------------------------------

  function countTicks() {
    const n = found.filter(f => f.tick.checked).length;
    $('import-use').textContent = `${forRandom() ? 'Take random poems from' : 'Add'} ${n === 1 ? 'this poem' : `these ${n} poems`}${forRandom() ? '' : ' to the book'}`;
    $('import-use').disabled = !n;
  }

  function showImport() {
    found = imported.split($('import-mode').value).map(poem => {
      const li = document.createElement('li'), tick = document.createElement('input'), text = document.createElement('span');
      tick.type = 'checkbox';
      tick.checked = poem.likely;
      tick.setAttribute('aria-label', poem.title);
      tick.onchange = countTicks;
      text.append(poemDetails(poem, `${poem.count} line${poem.count === 1 ? '' : 's'}`));
      li.append(tick, text);
      return { poem, tick, li };
    });
    $('import-list').replaceChildren(...found.map(f => f.li));
    say('import-status', found.length
      ? `“${imported.title}”: ${found.length} pieces. Those that look like poems are ticked; open one to check it. If poems are cut or run together, divide the book another way.`
      : 'Nothing found this way. Divide the book another way.');
    countTicks();
  }

  async function openEpub(file) {
    if (!file) return;
    $('import').hidden = true;
    $('file').disabled = true;
    say('import-status', 'Reading…');
    try {
      imported = await readEpub(await file.arrayBuffer(), (i, n) => say('import-status', `Reading part ${i} of ${n}…`));
      $('import-mode').replaceChildren(...Object.entries(MODES).map(([value, label]) => new Option(label, value)));
      $('import-author').value = imported.author;
      $('import').hidden = false;
      showImport();
    } catch (e) {
      say('import-status', `Could not read ${file.name}: ${e.message}`, true);
    }
    $('file').disabled = false;
    $('file').value = '';
  }

  $('file').onchange = () => openEpub($('file').files[0]);
  $('drop').ondragover = (e) => { e.preventDefault(); $('drop').classList.add('over'); };
  $('drop').ondragleave = () => $('drop').classList.remove('over');
  $('drop').ondrop = (e) => {
    e.preventDefault();
    $('drop').classList.remove('over');
    if (!$('file').disabled) openEpub(e.dataTransfer.files[0]);
  };
  $('import-mode').onchange = showImport;
  for (const [id, on] of [['import-all', true], ['import-none', false]]) {
    $(id).onclick = () => { for (const f of found) f.tick.checked = on; countTicks(); };
  }
  $('import-use').onclick = async () => {
    const author = $('import-author').value.trim();
    const poems = found.filter(f => f.tick.checked).map(({ poem }) => ({ title: poem.title, author, lines: poem.lines }));
    const many = `${poems.length} poem${poems.length === 1 ? '' : 's'}`;
    $('import').hidden = true;
    say('import-status', '');
    if (forRandom()) {
      const title = imported.title || 'Your EPUB';
      let saved = false;
      await withLibrary('random-status', 'Saving…', async () => {
        const result = await library.chooseSource(title, poems);
        saved = true;
        return result;
      });
      if (!saved) { $('import').hidden = false; return; }
      showSource();
      say('random-status', `${many} of “${title}” to choose from. Press “Get new poems” to put some on the reader.`);
    } else {
      book.push(...poems);
      if (!$('book-title').value) $('book-title').value = imported.title;
      say('import-status', `Added ${many} to your book below.`);
      showBook();
    }
  };

  // ---- saving -----------------------------------------------------------------------

  $('save').onclick = async () => {
    const title = $('book-title').value.trim() || (book.length === 1 ? book[0].title : 'Poems'), name = fileName(title);
    $('save').disabled = true;
    say('status', 'Saving…');
    try {
      const { value } = await library.saveBook(name, typeset({ title, poems: book }).bytes, () => confirm(`Replace /${FOLDER}/${name}? Its favorites are kept.`));
      say('status', value ? `Saved. On the reader, it is in the Library and in the ${FOLDER} folder, as ${name}.` : 'Not saved.');
    } catch (e) {
      say('status', `Could not save: ${e.message}`, true);
    }
    $('save').disabled = false;
  };

  // ---- settings of the reader ---------------------------------------------------------

  async function change(key, value, id, done) {
    try {
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
      if (!r.ok) throw new Error(await r.text());
      $(id).hidden = true;
      say('settings-status', done);
    } catch (e) {
      say('settings-status', `Could not change the setting: ${e.message}`, true);
    }
  }
  // The reader's alignment setting overrides a book's. 0 is Justify, 4 Book's Style.
  $('align-fix').onclick = () => change('paragraphAlignment', 4, 'align', 'Paragraph Alignment is now Book\'s Style.');
  // 2 is Bookmark
  $('hold-fix').onclick = () => change('longPressMenuFunction', 2, 'hold', 'Holding Select now sets a bookmark.');

  showSource();
  showBook();
  withLibrary('random-status', 'Reading your bookmarks…', library.sync);
  try {
    const list = await (await fetch('/api/settings?keys=paragraphAlignment,longPressMenuFunction')).json();
    $('align').hidden = !list.some(s => s.key === 'paragraphAlignment' && s.value === 0);
    $('hold').hidden = !list.some(s => s.key === 'longPressMenuFunction' && s.value !== 2);
  } catch (e) { /* only a hint */ }
  try {
    const { authors } = await (await fetch(DB + 'author')).json();
    container.querySelector('datalist').append(...authors.map(a => new Option(a)));
  } catch (e) { /* only suggestions */ }
});
