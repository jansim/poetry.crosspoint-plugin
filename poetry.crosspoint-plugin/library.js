// Favorites and the random poems. The reader cannot run plugin code, so a person
// marks a poem with a bookmark while reading, and this page reads the bookmark
// files the next time it is open.
//
// On the card, in /Poetry:
//   library.json          every favorite with its text, and which spine items of
//                         each book had a bookmark when last read; also the settings
//   Favorite Poems.epub   all favorites, rebuilt when they change
//   Random Poems.epub     replaced by each refresh
(function (root) {
  'use strict';
  const FOLDER = '/Poetry';
  const LIBRARY = 'library.json';
  const FAVORITES = 'Favorite Poems.epub', RANDOM = 'Random Poems.epub';
  const MARKS = '/.crosspoint/bookmarks';
  const MARKS_LIMIT = 48000;   // the reader loads no more than 50,000 bytes of bookmarks

  function createLibrary({ typeset, unzip, tidy, writeFile, ornament, screen, PROSE }) {
    // The same poem has the same id in every book: only its letters count.
    function idOf(p) {
      const letters = `${tidy(p.title)}|${tidy(p.author)}|${p.lines.join('')}`.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '');
      let hash = 0x811c9dc5;
      for (let i = 0; i < letters.length; i++) hash = Math.imul(hash ^ letters.charCodeAt(i), 0x01000193);
      return (hash >>> 0).toString(36);
    }

    // ---- the card ---------------------------------------------------------------------

    async function read(path) {   // null when there is no such file
      const r = await fetch('/download?path=' + encodeURIComponent(path), { cache: 'no-store' });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return r.arrayBuffer();
    }
    async function readJson(path) {
      const data = await read(path);
      return data && JSON.parse(new TextDecoder().decode(data));
    }
    async function list(folder) {
      const r = await fetch('/api/files?path=' + encodeURIComponent(folder), { cache: 'no-store' });
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(`${folder}: HTTP ${r.status}`);
      const files = await r.json();
      return Array.isArray(files) ? files.filter(f => !f.isDirectory).map(f => f.name) : [];
    }
    async function remove(path) {
      const r = await fetch('/delete', { method: 'POST', body: new URLSearchParams({ path }) });
      if (!r.ok && await read(path) !== null) throw new Error(`could not delete ${path}`);
    }
    // Through /upload, so that the reader drops its cache of an older copy and lists
    // a book in the Library. Returns false if the file exists and overwrite is not set.
    async function put(name, data, overwrite) {
      const form = new FormData();
      form.append('file', new Blob([data]), name);
      await fetch('/mkdir', { method: 'POST', body: new URLSearchParams({ name: FOLDER.slice(1), path: '/' }) });   // 400 when it exists
      const r = await fetch(`/upload?path=${FOLDER}${overwrite ? '&overwrite=1' : ''}`, { method: 'POST', body: form });
      if (r.ok) return true;
      const why = await r.text();
      if (!overwrite && /already exists/i.test(why)) return false;
      throw new Error(why || `HTTP ${r.status}`);
    }

    // ---- bookmarks ----------------------------------------------------------------------

    // Where the reader keeps the bookmarks of /Poetry/<name>.
    const marksName = (name) => `${FOLDER.slice(1)}/${name}`.replace(/[/\\]/g, '_').replace(/\.[^.]*$/, '') + '.json';

    // A book this plugin made: the poem of each spine item, if it has one.
    // Nothing for a book from elsewhere.
    async function readBook(data) {
      const files = unzip(data), xml = async (name) => new DOMParser().parseFromString(new TextDecoder().decode(await files.get(name)()), 'application/xml');
      if (!files.has('OEBPS/content.opf')) return [];
      const opf = await xml('OEBPS/content.opf');
      const hrefs = new Map([...opf.getElementsByTagName('item')].map(i => [i.getAttribute('id'), i.getAttribute('href')]));
      const spine = [...opf.getElementsByTagName('itemref')].map(i => hrefs.get(i.getAttribute('idref')));
      const poems = [];
      for (const file of spine) poems.push(/^poem\d+\.xhtml$/.test(file) ? readPoem(await xml('OEBPS/' + file)) : null);
      return poems;
    }

    // The poem of a page that epub.js wrote.
    function readPoem(page) {
      const lines = [];
      let title = '', author = page.querySelector('meta[name="author"]')?.getAttribute('content') || '';
      for (const e of page.querySelectorAll('h1, p')) {
        const kind = (e.getAttribute('class') || '').split(' ');
        if (e.localName === 'h1') title = e.textContent;
        else if (kind.includes('poet')) author = e.textContent;
        else if (kind.includes('part')) lines.push(...(lines.length ? [''] : []), e.textContent);
        else if (kind.includes('line') || kind.includes('prose')) {
          if (!e.previousElementSibling && lines.length) lines.push('');
          const indent = +(kind.find(k => /^i\d+$/.test(k)) || 'i0').slice(1);
          lines.push((kind.includes('prose') ? PROSE : ' '.repeat(indent)) + [...e.childNodes].map(n => (n.localName === 'i' ? `_${n.textContent}_` : n.textContent)).join(''));
        }
      }
      return { title, author, lines };
    }

    // ---- the library ----------------------------------------------------------------------

    let lib;
    const empty = () => ({ poems: {}, books: {}, seen: [], favorites: '' });
    const ornaments = () => (lib && lib.ornaments) || ornament;   // which kind ends each poem
    const variants = () => (lib && lib.variants) || 0;            // and how many different ones, 0 for any number
    const look = () => ({ ornaments: ornaments(), variants: variants(), screen });
    const save = () => put(LIBRARY, JSON.stringify(lib), true);

    function setFavorite(poem, on) {
      const id = idOf(poem);
      if (!on) delete lib.poems[id];
      else if (!lib.poems[id]) lib.poems[id] = { title: poem.title, author: poem.author, lines: poem.lines, since: Date.now() };
    }

    // Takes over what changed in the bookmarks since they were last read.
    async function sync() {
      lib = Object.assign(empty(), await readJson(`${FOLDER}/${LIBRARY}`));
      const books = (await list(FOLDER)).filter(f => /\.epub$/i.test(f)), files = await list(MARKS), problems = [];
      let changed = false;
      for (const name of Object.keys(lib.books)) if (!books.includes(name)) { delete lib.books[name]; changed = true; }
      if (!books.includes(FAVORITES)) lib.favorites = '';   // deleted on the reader: make it again
      for (const name of books) {
        try {
          const file = files.includes(marksName(name)) ? await readJson(`${MARKS}/${marksName(name)}`) : { bookmarks: [] };
          const before = lib.books[name] || [], now = [...new Set(file.bookmarks.map(b => b.si))];
          const added = now.filter(i => !before.includes(i)), gone = before.filter(i => !now.includes(i));
          if (!added.length && !gone.length) continue;
          const poems = await readBook(await read(`${FOLDER}/${name}`));
          for (const i of added) if (poems[i]) setFavorite(poems[i], true);
          for (const i of gone) if (poems[i]) setFavorite(poems[i], false);
          lib.books[name] = now;
          changed = true;
        } catch (e) {
          problems.push(`${name}: ${e.message}`);
        }
      }
      if (changed) await save();
      return problems;
    }

    // A new book under a name has none of the bookmarks of the old one.
    async function forget(name) {
      if (lib.books[name]) { delete lib.books[name]; await save(); }
      if ((await list(MARKS)).includes(marksName(name))) await remove(`${MARKS}/${marksName(name)}`);
    }

    // Makes the favorites book and its bookmarks agree with the library. Each
    // favorite is bookmarked in it, so taking the bookmark off is a way to drop it.
    async function writeFavorites() {
      const poems = Object.values(lib.poems).sort((a, b) => a.since - b.since), wanted = poems.map(idOf).join() + (ornaments() === 'none' ? '' : ` ${ornaments()}${variants() ? ` ${variants()}` : ''}`);
      if (lib.favorites === wanted) return;
      lib.favorites = '';   // until all of it is written
      await forget(FAVORITES);
      await save();
      if (!poems.length) {
        await remove(`${FOLDER}/${FAVORITES}`);
      } else {
        const { pack, docs } = typeset({ title: 'Favorite Poems', poems, options: look() });
        await put(FAVORITES, await pack(), true);
        const total = docs.reduce((n, d) => n + d.size, 0), bookmarks = [];
        let before = 0;
        docs.forEach((d, i) => {
          // just inside the page, as its edge also belongs to the page before
          if (d.poem !== undefined) bookmarks.push({
            xpath: `/body/DocFragment[${i + 1}]/body`, percentage: +((before + d.size * 0.01) / total).toFixed(7), summary: tidy(poems[d.poem].title).slice(0, 40), si: i, pc: 0, pp: 0,
          });
          before += d.size;
        });
        const text = JSON.stringify({ bookmarks });
        if (text.length < MARKS_LIMIT) {
          await writeFile(`${MARKS}/${marksName(FAVORITES)}`, btoa(unescape(encodeURIComponent(text))));
          lib.books[FAVORITES] = bookmarks.map(b => b.si);
        }
      }
      lib.favorites = wanted;
      await save();
    }

    // Replaces the random poems with count others. draw(n) gives up to n random poems, and is
    // called until there are enough that are new and not longer than maxLines.
    async function refresh({ count, maxLines, draw }) {
      const picked = new Map(), spare = new Map(), seen = new Set(lib.seen);
      for (let round = 0; round < 8 && picked.size < count; round++) {
        for (const p of await draw(count - picked.size)) {
          const id = idOf(p);
          if (picked.size === count) break;
          // favorites have their own book
          if (picked.has(id) || lib.poems[id] || p.lines.filter(l => l.trim()).length > maxLines) continue;
          (seen.has(id) ? spare : picked).set(id, p);
        }
      }
      // once everything has been shown, start again
      for (const [id, p] of spare) if (picked.size < count && !picked.has(id)) picked.set(id, p);
      if (!picked.size) throw new Error('no poems of this length found');
      const { pack } = typeset({
        title: 'Random Poems', poems: [...picked.values()], options: look(),
        end: 'That was the last one. For new poems, open File Transfer and press Get new poems in the Poetry card of the Plugins page. Poems you bookmarked move to Favorite Poems.',
      });
      const bytes = await pack();
      await forget(RANDOM);
      await put(RANDOM, bytes, true);
      lib.seen = [...lib.seen.filter(id => !picked.has(id)), ...picked.keys()];
      lib.settings = { count, maxLines };
      lib.random = { count: picked.size, at: Date.now() };
      await save();
    }

    // One thing at a time, each on what is on the card now: the reader may have been
    // used, and its bookmarks changed, while the page stayed open.
    let queue = Promise.resolve();
    const run = (work) => {
      const result = queue.then(async () => {
        const problems = await sync();
        const value = work && await work();
        await writeFavorites();
        return { value, problems };
      });
      queue = result.catch(() => {});
      return result;
    };

    return {
      sync: () => run(),
      setFavorite: (poem, on) => run(async () => { setFavorite(poem, on); await save(); }),
      setOrnaments: (kind, variants) => run(async () => { Object.assign(lib, { ornaments: kind, variants }); await save(); }),   // also makes the favorites again
      refresh: (options) => run(() => refresh(options)),
      // Saves a book; ask() decides about replacing one of the same name.
      saveBook: (name, bytes, ask) => run(async () => {
        if (name === FAVORITES || name === RANDOM) throw new Error('this name is taken by the plugin, choose another title');
        if (!await put(name, bytes, false)) {
          if (!ask()) return false;
          await put(name, bytes, true);
        }
        await forget(name);
        return true;
      }),
      poems: () => Object.values(lib ? lib.poems : {}),
      get settings() { return lib && lib.settings; },   // of the last refresh
      get look() { return look(); },   // options for typeset
      get random() { return lib && lib.random; },
    };
  }

  root.PoetryLibrary = { createLibrary };
})(self);
