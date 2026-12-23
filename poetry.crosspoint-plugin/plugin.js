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
      .poetry input, .poetry select, .poetry textarea { width: 100%; box-sizing: border-box; padding: 8px 12px; border: 1px solid var(--control-border); border-radius: 6px; background: var(--card-bg); color: var(--font-color); font: inherit; }
      .poetry textarea { min-height: 11em; white-space: pre; overflow-x: auto; }
      .poetry .bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
      .poetry .bar > select { flex: 0 1 9em; width: auto; }
      .poetry .bar > input { flex: 1 1 12em; width: auto; min-width: 0; }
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
      .poetry details { margin: 12px 0; }
      .poetry summary { cursor: pointer; }
    </style>
    <div class="poetry">
      <h2>Poetry</h2>
      <h3>Random poems</h3>
      <p class="poetry-msg" data-id="random-status" role="status">Reading your bookmarks…</p>
      <div class="bar">
        <button class="action-btn" type="button" data-id="refresh" disabled>Refresh</button>
        <select data-id="source" aria-label="Draw from" hidden><option value="">From PoetryDB</option></select>
        <select data-id="length" aria-label="Length">
          <option value="40">Up to 40 lines</option><option value="100">Up to 100 lines</option><option value="250" selected>Up to 250 lines</option>
        </select>
      </div>
      <h3>Favorites</h3>
      <div class="bar">
        <select data-id="order" aria-label="Sort by"><option value="new">Newest first</option><option value="author">By poet</option><option value="title">By title</option></select>
        <input data-id="filter" type="search" placeholder="Filter" aria-label="Filter">
      </div>
      <p class="poetry-msg" data-id="library-status" role="status"></p>
      <ul class="found" data-id="library"></ul>
      <details>
        <summary>How to favorite while reading</summary>
        <p>Bookmark a poem to make it a favorite. Remove the bookmark in “Favorite Poems” to drop it. Then come back to this page: it reads the bookmarks.</p>
        <div data-id="hold" hidden>
          <p>Holding Select can set a bookmark, which is quicker than the menu. This applies to all books.</p>
          <button class="folder-action-btn" type="button" data-id="hold-fix">Bookmark by holding Select</button>
        </div>
      </details>
      <h3>Make a book</h3>
      <p>Pick poems and save them as a book set for verse. It goes in the /${FOLDER} folder.</p>
      <form class="bar" data-id="search">
        <select data-id="field" aria-label="Search in">
          <option value="author">Poet</option><option value="title">Title</option><option value="lines">Words</option>
        </select>
        <input data-id="query" type="search" placeholder="Emily Dickinson" aria-label="Search for" list="poetry-poets">
        <datalist id="poetry-poets"></datalist>
        <button class="action-btn" type="submit">Search</button>
        <button class="folder-action-btn" type="button" data-id="random">Surprise me</button>
      </form>
      <p class="poetry-msg" data-id="found-status" role="status"></p>
      <ul class="found" data-id="found"></ul>
      <details>
        <summary>Add a poem of your own</summary>
        <label for="poetry-own-title">Title</label><input id="poetry-own-title" data-id="own-title">
        <label for="poetry-own-author">Poet</label><input id="poetry-own-author" data-id="own-author">
        <label for="poetry-own-text">Poem (a blank line between stanzas, spaces for indents)</label>
        <textarea id="poetry-own-text" data-id="own-text" wrap="off"></textarea>
        <div class="bar"><button class="folder-action-btn" type="button" data-id="own-add">Add to the book</button></div>
      </details>
      <p>Have an EPUB of poems that looks bad on the reader? The <a href="${FORMATTER}" target="_blank" rel="noopener">Poetry Formatter</a> website sets it anew.</p>
      <h3>Your book</h3>
      <p class="poetry-msg" data-id="book-count"></p>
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
      <p class="poetry-msg" data-id="status" role="status"></p>
      <div data-id="align" hidden>
        <p>The reader is set to justify paragraphs, which stretches lines of verse that are too long for the screen. This setting applies to all books.</p>
        <button class="folder-action-btn" type="button" data-id="align-fix">Use each book's own alignment</button>
      </div>
    </div>`;
  const $ = (id) => container.querySelector(`[data-id="${id}"]`);
  const say = (id, text, bad = false) => { $(id).textContent = text; $(id).classList.toggle('bad', bad); };

  const load = (file, name) => new Promise((resolve, reject) => {
    if (window[name]) return resolve(window[name]);
    const s = document.createElement('script');
    s.src = api.pluginFile(file);
    s.onload = () => resolve(window[name]);
    s.onerror = () => reject(new Error(`could not load ${file}`));
    document.body.appendChild(s);
  });
  await load('cover.js', 'poetryCover');
  const { typeset, tidy, fileName, stanzas, unzip } = await load('epub.js', 'PoetryEpub');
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

  function showLibrary() {
    const all = library.poems(), words = $('filter').value.trim().toLowerCase(), source = library.source;
    const at = library.random && new Date(library.random.at).toLocaleDateString();
    say('random-status', library.random
      ? `${library.random.count} random poems on the reader since ${at}, and ${all.length} favorite${all.length === 1 ? '' : 's'}. Refresh replaces the random ones and keeps the favorites.`
      : `Refresh puts ${library.RANDOM_COUNT} random poems on the reader, to read offline as “Random Poems”.`);
    $('source').hidden = !source;   // a book chosen with an older version of the plugin
    $('source').replaceChildren(new Option('From PoetryDB', ''), ...(source ? [new Option(`From ${source}`, source, true, true)] : []));

    const by = {
      new: (a, b) => b.since - a.since,
      author: (a, b) => a.author.localeCompare(b.author), title: (a, b) => a.title.localeCompare(b.title),
    }[$('order').value];
    const shown = all.filter(p => !words || `${p.title}\n${p.author}\n${p.lines}`.toLowerCase().includes(words)).sort(by);
    say('library-status', shown.length ? `${shown.length} poem${shown.length === 1 ? '' : 's'}.` : words ? 'Nothing matches.' : 'None yet.');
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
  $('refresh').onclick = () => withLibrary('random-status', 'Getting new poems…', () => library.refresh({
    maxLines: +$('length').value,
    draw: () => query('random/15/title,author,lines'),   // few at a time, as the reader relays only small answers
  }));
  $('source').onchange = () => withLibrary('random-status', 'Saving…', () => library.dropSource());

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
    $('book-count').textContent = !book.length ? 'No poems yet.' : book.length > 1 ? `${book.length} poems, in this order.` : '1 poem.';
    $('save').disabled = $('clear').disabled = !book.length;
    $('shuffle').disabled = book.length < 2;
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

  $('search').onsubmit = (e) => {
    e.preventDefault();
    const q = term($('query').value);
    if (q) search(`${$('field').value}/${q}`);
  };
  $('field').onchange = () => {
    const f = $('field').value;
    $('query').placeholder = { author: 'Emily Dickinson', title: 'Ozymandias', lines: 'daffodils' }[f];
    f === 'author' ? $('query').setAttribute('list', 'poetry-poets') : $('query').removeAttribute('list');
  };
  $('random').onclick = () => search('random/10');

  $('own-add').onclick = () => {
    const lines = $('own-text').value;
    if (!stanzas(lines).length) { say('status', 'Paste the poem first.', true); return; }
    book.push({ title: $('own-title').value.trim() || 'Untitled', author: $('own-author').value.trim(), lines });
    for (const id of ['own-title', 'own-author', 'own-text']) $(id).value = '';
    say('status', '');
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
    const title = $('book-title').value.trim() || (book.length === 1 ? book[0].title : 'Poems'), name = fileName(title);
    $('save').disabled = true;
    say('status', 'Saving…');
    try {
      const { value } = await library.saveBook(name, typeset({ title, poems: book }).bytes, () => confirm(`Replace /${FOLDER}/${name}? Its favorites are kept.`));
      say('status', value ? `Saved /${FOLDER}/${name}` : 'Not saved.');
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
      say('status', done);
    } catch (e) {
      say('status', `Could not change the setting: ${e.message}`, true);
    }
  }
  // The reader's alignment setting overrides a book's. 0 is Justify, 4 Book's Style.
  $('align-fix').onclick = () => change('paragraphAlignment', 4, 'align', 'Paragraph Alignment is now Book\'s Style.');
  // 2 is Bookmark
  $('hold-fix').onclick = () => change('longPressMenuFunction', 2, 'hold', 'Holding Select now sets a bookmark.');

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
