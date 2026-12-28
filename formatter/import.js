// Takes the poems out of an existing EPUB, whatever its typesetting. The browser
// lays each chapter out in a hidden frame, and stanzas and indents are read from
// where the lines end up rather than from the markup, which differs in every book.
(function (root) {
  'use strict';
  const { unzip, PROSE } = root.PoetryEpub;

  // ---- the EPUB's files -----------------------------------------------------------

  // A link in the file `from`, as [file, fragment].
  function resolve(from, href) {
    const [path, fragment = ''] = href.split('#');
    const decode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
    if (!path) return [from, decode(fragment)];
    const parts = from.split('/').slice(0, -1);
    for (const p of decode(path).split('/')) p === '..' ? parts.pop() : p !== '.' && parts.push(p);
    return [parts.join('/'), decode(fragment)];
  }

  const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
  const clean = (s) => s.replace(/[\u00ad\u200b\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();

  async function openBook(buffer) {
    const files = unzip(buffer);
    const text = async (name) => {
      const read = files.get(name);
      if (!read) throw new Error(`the EPUB lacks ${name}`);
      return new TextDecoder().decode(await read());
    };
    const xml = async (name) => new DOMParser().parseFromString(await text(name), 'application/xml');
    if (files.has('META-INF/rights.xml') || files.has('META-INF/license.lcpl')) throw new Error('the book is copy-protected');

    const opfName = all(await xml('META-INF/container.xml'), 'rootfile')[0]?.getAttribute('full-path');
    const opf = await xml(opfName);
    const items = new Map(all(opf, 'item').map(i => [i.getAttribute('id'), i]));
    const path = (i) => resolve(opfName, i.getAttribute('href'))[0];
    const nav = [...items.values()].find(i => /\bnav\b/.test(i.getAttribute('properties') || ''));
    const ncx = [...items.values()].find(i => i.getAttribute('media-type') === 'application/x-dtbncx+xml');

    const toc = new Map();   // file -> Map(fragment -> title)
    const addToc = (from, href, title) => {
      if (!href || !clean(title)) return;
      const [file, fragment] = resolve(from, href);
      if (!toc.has(file)) toc.set(file, new Map());
      if (!toc.get(file).has(fragment)) toc.get(file).set(fragment, clean(title));
    };
    if (nav && files.has(path(nav))) {
      const lists = all(await xml(path(nav)), 'nav');
      const list = lists.find(n => /\btoc\b/.test(n.getAttribute('epub:type') || '')) || lists[0];
      if (list) for (const a of all(list, 'a')) addToc(path(nav), a.getAttribute('href'), a.textContent);
    }
    if (!toc.size && ncx && files.has(path(ncx))) {
      for (const p of all(await xml(path(ncx)), 'navPoint')) {
        addToc(path(ncx), all(p, 'content')[0]?.getAttribute('src'), all(p, 'text')[0]?.textContent || '');
      }
    }
    const spine = all(opf, 'itemref').map(r => items.get(r.getAttribute('idref'))).filter(i => i && i !== nav).map(path).filter(f => files.has(f));
    const types = new Map([...items.values()].map(i => [path(i), i.getAttribute('media-type')]));
    return {
      opf, opfName, types, title: clean(all(opf, 'title')[0]?.textContent || ''), author: clean(all(opf, 'creator')[0]?.textContent || ''),
      files, text, toc, spine,
    };
  }

  // ---- reading lines off the laid-out page ------------------------------------------

  const DROP = 'script,style,link,meta,base,iframe,object,embed,video,audio,svg,math,template,noscript,form,' +
    '#pg-header,#pg-footer,.pg-boilerplate,#pg-machine-header';

  function parsePage(source) {
    const page = new DOMParser().parseFromString(source, 'application/xhtml+xml');
    if (!page.getElementsByTagName('parsererror').length && page.body) return page;
    // HTML has no <a id="x"/>: give such elements an end tag
    const tags = source.replace(/<(?!(?:br|hr|img|meta|link|input|col|wbr)\b)([a-z][\w:]*)((?:\s[^<>]*?)?)\/>/gi, '<$1$2></$1>');
    return new DOMParser().parseFromString(tags, 'text/html');
  }

  async function pageCss(book, name, page) {
    let css = '';
    for (const e of page.querySelectorAll('link[rel~="stylesheet"], style')) {
      if (e.localName === 'style') { css += e.textContent + '\n'; continue; }
      const file = resolve(name, e.getAttribute('href') || '')[0];
      if (book.files.has(file)) css += await book.text(file) + '\n';
    }
    // nothing may be loaded from the network, and columns or narrow pages only get in the way
    return css.replace(/@import[^;]*;/gi, '').replace(/url\([^)]*\)/gi, 'none') +
      '\n* { max-width: none !important; columns: auto !important; position: static !important; }' +
      '\nhtml, body { width: auto !important; height: auto !important; }';
  }

  // The nodes below a and b, which are alike, in pairs.
  function* pairs(a, b) {
    const walk = (n) => n.ownerDocument.createTreeWalker(n), x = walk(a), y = walk(b);
    while (x.nextNode() && y.nextNode()) yield [x.currentNode, y.currentNode];
  }

  function readLines(frame, page, css, anchors, untouched) {
    const doc = frame.contentDocument, view = frame.contentWindow, lines = [];
    const source = new Map(page.body ? pairs(page.body, untouched.body) : []), shown = new Map();
    for (const e of page.querySelectorAll(DROP)) e.remove();
    for (const img of page.querySelectorAll('img')) {   // a drop cap can be a picture
      const alt = (img.getAttribute('alt') || '').trim();
      const text = page.createTextNode(alt.length === 1 ? alt : '');
      source.set(text, source.get(img));
      img.replaceWith(text);
    }
    const style = doc.createElement('style');
    style.textContent = css;
    doc.head.replaceChildren(style);
    for (const [to, from] of [[doc.documentElement, page.documentElement], [doc.body, page.body]]) {
      for (const a of ['class', 'id', 'style']) from?.hasAttribute(a) ? to.setAttribute(a, from.getAttribute(a)) : to.removeAttribute(a);
    }
    doc.body.replaceChildren(...[...(page.body?.childNodes || [])].map(n => doc.importNode(n, true)));
    if (page.body) for (const [from, to] of pairs(page.body, doc.body)) shown.set(to, source.get(from));

    let runs = [], hr = false, pageBreak = false, toc = anchors.get(''), blocks = 0;
    const rectAt = (node, i) => {
      const r = doc.createRange();
      r.setStart(node, i);
      r.setEnd(node, i + 1);
      return r.getBoundingClientRect();
    };
    const flush = () => {
      const seen = runs.filter(r => clean(r.text));
      const plain = clean(runs.map(r => r.text).join(''));
      if (plain) {
        const first = seen[0], last = seen[seen.length - 1];
        const a = rectAt(first.node, first.from + first.text.search(/[^\s\u00ad\u200b\u2060\ufeff]/));
        const z = rectAt(last.node, last.from + last.text.trimEnd().length - 1);
        const cs = view.getComputedStyle(last.node.parentElement), block = first.block, bs = view.getComputedStyle(block);
        let marked = '';
        for (let i = 0; i < runs.length;) {   // neighbouring italics become one _run_
          const italic = runs[i].italic;
          let s = '';
          while (i < runs.length && runs[i].italic === italic) s += runs[i++].text;
          marked += italic ? s.replace(/^(\s*)(.*\w.*?)(\s*)$/s, '$1_$2_$3') : s;
        }
        lines.push({
          text: plain, marked: clean(marked), italic: seen.every(r => r.italic),
          top: Math.min(a.top, z.top), bottom: Math.max(a.bottom, z.bottom), size: parseFloat(cs.fontSize),
          x: /center|right|end/.test(bs.textAlign) ? null : a.left, textIndent: parseFloat(bs.textIndent) || 0, block,
          bold: seen.every(r => +view.getComputedStyle(r.node.parentElement).fontWeight >= 600),
          heading: first.node.parentElement.closest('h1,h2,h3,h4,h5,h6')?.localName || '',
          named: /title|head(?:ing|er)?(?![a-z])/i.test(block.getAttribute('class') || ''),
          link: seen.every(r => r.node.parentElement.closest('a[href]')), toc, hr, pageBreak, node: shown.get(first.node),
        });
        toc = undefined;
        hr = pageBreak = false;
      }
      runs = [];
    };
    const walk = (e, block) => {
      const cs = view.getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      for (const id of [e.id, e.localName === 'a' && e.getAttribute('name')]) {
        if (id && anchors.has(id)) { if (clean(runs.map(r => r.text).join(''))) flush(); toc = anchors.get(id); }
      }
      const type = e.getAttribute('epub:type') || '';
      if (/noteref|pagebreak/.test(type) || (e.localName === 'sup' && e.querySelector('a'))) return;
      if (/^\W*\d+\W*$/.test(e.textContent) && (cs.float === 'right' || /page-?num|line-?num/i.test(e.getAttribute('class') || ''))) return;
      if (e.localName === 'br') return flush();
      if (e.localName === 'hr') { flush(); hr = true; return; }
      const cell = cs.display === 'table-cell', inline = /^(inline|contents|ruby)/.test(cs.display) || cell || cs.float === 'left';
      if (!inline) { flush(); block = e; }
      if (/page|left|right|always/.test(cs.breakBefore)) pageBreak = true;
      const pre = /^(pre|break)/.test(cs.whiteSpace), italic = /italic|oblique/.test(cs.fontStyle);
      for (const n of e.childNodes) {
        if (n.nodeType === 1) walk(n, block);
        if (n.nodeType !== 3) continue;
        let from = 0;
        for (const text of pre ? n.data.split('\n') : [n.data]) {
          if (from) flush();
          if (text) runs.push({ node: n, from, text, italic, block });
          from += text.length + 1;
        }
      }
      if (cell && runs.length) runs.push({ node: runs[runs.length - 1].node, from: 0, text: ' ', italic: false, block });
      if (!inline) flush();
      if (/page|left|right|always/.test(cs.breakAfter)) pageBreak = true;
    };
    walk(doc.body, doc.body);
    // the space above each line; unknown for the first one of a file
    lines.forEach((l, i) => { l.gap = i ? Math.max(0, l.top - lines[i - 1].bottom) + (l.bottom - l.top) : null; });
    lines.forEach((l, i) => {
      l.first = lines[i - 1]?.block !== l.block;   // of its block
      l.shared = !l.first || lines[i + 1]?.block === l.block;
    });
    return lines;
  }

  async function layOut(book, onProgress = () => {}) {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin');   // the book's scripts must not run
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:absolute;left:-9999px;top:0;width:3000px;height:600px;border:0;visibility:visible';
    frame.srcdoc = '<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"></head><body></body></html>';
    const ready = new Promise(r => { frame.onload = r; });
    document.body.appendChild(frame);
    try {
      await ready;
      if (!frame.contentDocument) throw new Error('this page is in a sandbox, which keeps it from laying out the book: open it in a tab of its own');
      const lines = [];
      book.pages = [];   // as they are in the book
      for (const [i, name] of book.spine.entries()) {
        onProgress(i + 1, book.spine.length);
        const page = parsePage(await book.text(name)), css = await pageCss(book, name, page), untouched = page.cloneNode(true);
        const found = readLines(frame, page, css, book.toc.get(name) || new Map(), untouched);
        book.pages.push(untouched);
        if (found.length) found[0].file = true;
        for (const l of found) { delete l.block; lines.push(Object.assign(l, { part: i })); }
      }
      return lines;
    } finally {
      frame.remove();
    }
  }

  // ---- poems --------------------------------------------------------------------------

  const quartile = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 4)];
  // Whether a line stands further below the last one than lines usually do. Not in
  // proportion: a book can have a wide space between all lines and little more above a stanza.
  const isWide = (l, normal) => l.gap > normal + l.size * 0.35;
  const isNumber = (s) => /^(?:[IVXLC]+|\d{1,3})\.?$/.test(s);
  const isCaps = (s) => /\p{Lu}.*\p{Lu}.*\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s);
  const SMALL = /^(?:a|an|and|as|at|but|by|for|from|in|into|nor|of|on|or|the|to|with)$/;
  // THE LONELY HOUSE to The Lonely House
  const uncap = (s) => s.toLowerCase().replace(/[\p{L}\p{N}'\u2019]+/gu, (w, at, whole) =>
    (/^(?:x{0,3}(?:ix|iv|v?i{0,3}))$/.test(w) ? w.toUpperCase() : at && SMALL.test(w) && !/[:.] $/.test(whole.slice(0, at)) ? w : w[0].toUpperCase() + w.slice(1)));
  const same = (a, b) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const NOT_POEMS = /^(?:(?:table of )?contents|index\b.*|copyright.*|about the .*|(?:author.s |editor.s |translator.s )?(?:introduction|preface|foreword|afterword|notes?)|acknowledge?ments?|bibliography|title page|cover|imprint|colophon|uncopyright|dedication|also by .*|transcriber.*|(?:index|list) of .*|(?:notes?|introduction) (?:on|to) .*|footnotes|advertisement|publisher.*|(?:the full )?project gutenberg.*|e-?text .*)\W*$/i;

  // How a book is divided: 'auto', or by one kind of mark only.
  const MODES = { auto: 'Best guess', toc: 'Table of contents', titles: 'Titles on the page', files: 'Pages' };

  function split(lines, mode = 'auto') {
    if (!lines.length) return [];
    const sizes = new Map();
    for (const l of lines) sizes.set(l.size, (sizes.get(l.size) || 0) + l.text.length);
    const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
    const boldBody = lines.filter(l => l.bold).length > lines.length / 2;
    const normal = quartile(lines.filter(l => l.gap !== null).map(l => l.gap)) || body;
    const hasToc = lines.some(l => l.toc);

    // Numbers standing alone head the poems in some books (Dickinson, Housman) and
    // the stanzas or sections of a poem in others. In the first kind nearly every
    // line comes after such a number.
    let under = false, numberedLines = 0;
    lines.forEach((l, i) => {
      if (isNumber(l.text)) under = true;
      else if (l.toc || (l.heading && !isNumber(lines[i - 1]?.text || ''))) under = false;
      if (under) numberedLines++;
    });
    const numbered = numberedLines > lines.length * 0.6;

    const poems = [];
    let poem;
    const start = () => poems.push(poem = { titles: [], lines: [] });
    start();
    lines.forEach((l, i) => {
      const next = lines[i + 1];
      const alone = !next || next.gap === null || isWide(next, normal) || !!next.heading;
      const short = l.text.length < 90;
      const mark = l.hr || l.pageBreak || l.file;
      const title = short && !l.link && (!!l.heading || l.size >= body * 1.15 || (l.named && alone) || (l.bold && !boldBody && alone) ||
        (l.toc && same(l.toc, l.text) && alone) || (isCaps(l.text) && alone && (l.gap === null || isWide(l, normal))) ||
        (isNumber(l.text) && alone && (mark || mode === 'titles' || numbered)));
      // a number below a poem's own title is a section of it, not the next poem
      const above = poem.titles[0];
      const section = mode !== 'titles' && isNumber(l.text) && !l.toc && !numbered && above && !isNumber(above.text) &&
        (!l.heading || l.heading !== above.heading);
      const begins = {
        auto: l.toc || l.hr || l.pageBreak || (l.file && !hasToc) || (title && !section),
        toc: l.toc, titles: title, files: l.file || l.pageBreak,
      }[mode];
      if (begins && (poem.lines.length || (l.toc && mode !== 'titles' && poem.titles.length))) start();
      if (begins && l.toc) poem.toc = l.toc;
      poem.first ||= l;
      poem.last = l;
      if (title && !section && !poem.lines.length) poem.titles.push(l);
      else poem.lines.push(section ? { ...l, section } : l);
    });
    let whole = '';   // the title above "Part I", "Part II"
    const found = [];
    for (const [i, p] of poems.entries()) {
      if (!p.lines.length) { whole = nameOf(p); continue; }
      const done = finish(p, normal), before = poems[i - 1]?.last, after = poems[i + 1]?.first;
      // where it is in the book; from and to are null at the start and end of a file
      done.place = {
        first: p.first.part, last: p.last.part,
        from: before?.part === p.first.part ? p.first.node : null, to: after?.part === p.last.part ? after.node : null,
      };
      if (/^(?:part|book|canto|section|chapter)\s+\w+$/i.test(done.title)) { if (whole) done.title = `${whole}: ${done.title}`; }
      else whole = '';
      found.push(done);
    }
    return keepMiddle(found);
  }

  // What does not look like a poem is only left out before the first poems and after the
  // last ones; between them it is taken for an unusual poem. A title page or an epigraph
  // can look like a poem too, so it takes three in a row (or as many as there are).
  function keepMiddle(pieces) {
    for (let run = 3; run; run--) {
      const starts = pieces.map((p, i) => i).filter(i => i + run <= pieces.length && pieces.slice(i, i + run).every(p => p.likely));
      if (!starts.length) continue;
      const first = starts[0], last = starts[starts.length - 1] + run - 1;
      return pieces.map((p, i) => (i > first && i < last ? { ...p, likely: true } : p));
    }
    return pieces;
  }

  const bare = (s) => s.replace(/(?<=\p{L})\.$/u, '');
  function nameOf({ titles, toc }) {
    // a number, and the heading of the part above it, only matter without a title
    const names = titles.map(t => t.text), lastNumber = names.findLastIndex(isNumber);
    let title = names.slice(lastNumber + 1).map(t => bare(t)).join(': ') || names[lastNumber] || '';
    if (toc && (!title || isCaps(title)) && !isNumber(toc) && !isNumber(title)) title = bare(toc);
    return isCaps(title) && !isNumber(title) ? uncap(title) : title;
  }

  function finish({ titles, lines, toc }, bookNormal) {
    const gaps = lines.slice(1).map(l => l.gap).filter(g => g !== null);
    const normal = gaps.length >= 4 ? Math.max(quartile(gaps), bookNormal * 0.8) : bookNormal;
    // In a paragraph of several lines a first-line indent is the book's habit,
    // not the poem's. In a paragraph per line it is how the poem is indented.
    const stanzaBlocks = lines.filter(l => l.shared).length > lines.length / 2;
    const left = lines.map((l) => (l.x === null ? null
      : l.x - (stanzaBlocks && l.first ? l.textIndent : 0)));
    const edge = Math.min(...left.filter(x => x !== null));
    const mostlyItalic = lines.filter(l => l.italic).length > lines.length / 2;
    // Paragraphs of a prose poem, which are no lines of verse. Very long lines of verse
    // (Ginsberg) are told from them by the hanging indent that books give those.
    const long = lines.filter(l => l.text.length > 200 && l.textIndent >= 0 && l.x !== null);
    const isProse = (l) => long.includes(l) || (long.length > 0 && l.textIndent >= 0 && l.x !== null &&
      (l.text.length > 80 || (l.textIndent > 0 && l.textIndent === long[0].textIndent)));
    const out = [];
    lines.forEach((l, i) => {
      const before = lines[i - 1];
      const stanza = i && (l.gap === null ? /[.!?\u2026]["'\u201d\u2019)]*$/.test(before.text) : isWide(l, normal));
      if (stanza || (i && (l.section || before.section))) out.push('');
      const indent = left[i] === null ? 0 : Math.round((left[i] - edge) / (l.size * 0.25));
      const text = mostlyItalic ? l.text : l.marked;
      out.push(isProse(l) ? PROSE + text : ' '.repeat(Math.min(indent, 40)) + text);
    });

    let title = nameOf({ titles, toc });
    const opening = lines[0].text.replace(/[\s,;:.\u2014-]+$/, '');
    if (!title) title = opening;
    else if (isNumber(title)) title = `${title.replace(/\.$/, '')}. ${opening}`;
    if (title.length > 90) title = title.slice(0, 88).replace(/\s+\S*$/, '') + '\u2026';

    const letters = lines.reduce((n, l) => n + l.text.length, 0);
    const prose = letters / lines.length > 85 || lines.some(l => l.text.length > 300);
    const links = lines.filter(l => l.link).length > lines.length / 2;
    const likely = !prose && !links && lines.length > 1 && !NOT_POEMS.test(title) && !/\bISBN\b|\u00a9|all rights reserved/i.test(lines.map(l => l.text).join(' '));
    return { title, lines: out, count: lines.length, likely };
  }

  // ---- what is kept of the book ---------------------------------------------------------

  // The metadata as it was, for epub.js, except for the title, subtitle and poet if they were
  // changed. A subtitle is not added, as readers may take it for the title.
  function keepMetadata(opf, title, subtitle, author) {
    const root = opf.documentElement, old = all(opf, 'metadata')[0];
    if (!old) return undefined;
    const DC = 'http://purl.org/dc/elements/1.1/', OPF = 'http://www.idpf.org/2007/opf';
    const meta = old.cloneNode(true), version = /^3/.test(root.getAttribute('version')) ? '3.0' : '2.0';
    const dc = (name) => [...meta.getElementsByTagNameNS(DC, name)];
    const refining = (e) => all(meta, 'meta').filter(m => e.id && m.getAttribute('refines') === '#' + e.id);
    const add = (name, text) => {
      const e = opf.createElementNS(DC, 'dc:' + name);
      e.textContent = text;
      (dc('title')[0]?.parentNode || meta).append(e, '\n');
      return e;
    };
    for (const [name, text] of [['title', title], ['creator', author]]) {
      const e = dc(name)[0];
      if (clean(e?.textContent || '') === text) continue;
      if (e) for (const m of refining(e)) m.remove();   // such as how to sort the old name
      if (e && !text) { e.remove(); continue; }
      if (e) { e.textContent = text; e.removeAttributeNS(OPF, 'file-as'); } else if (text) add(name, text);
      for (const m of all(meta, 'meta')) if (m.getAttribute('name') === `calibre:${name === 'title' ? 'title' : 'author'}_sort`) m.remove();
    }
    const second = findSubtitle(meta);
    if (second && !subtitle) second.remove();
    else if (second && clean(second.textContent) !== subtitle) second.textContent = subtitle;
    // what is about files or a page layout that the new book does not have
    for (const m of all(meta, 'meta')) {
      const property = m.getAttribute('property') || '';
      if (m.getAttribute('name') === 'cover' || /^(?:rendition:|media:)/.test(property)) m.remove();
    }
    for (const l of all(meta, 'link')) if (!/^https?:/i.test(l.getAttribute('href') || '')) l.remove();
    for (const m of all(meta, 'meta')) {
      const refines = m.getAttribute('refines');
      if (refines && !(refines[0] === '#' && [...meta.querySelectorAll('[id]')].some(e => e.id === refines.slice(1)))) m.remove();
    }
    if (!dc('language').length) add('language', 'en');
    const uid = dc('identifier').find(e => e.id && e.id === root.getAttribute('unique-identifier'));
    const attributes = [...root.attributes].filter(a => /^(?:prefix|xml:lang|dir)$/.test(a.name) && (version === '3.0' || a.name === 'xml:lang'))
      .map(a => `${a.name}="${a.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')}"`);
    return {
      version, uid: uid && clean(uid.textContent),
      attributes: [`unique-identifier="${uid ? uid.id.replace(/["&<]/g, '') : 'typeset-id'}"`, ...attributes].join(' '),
      metadata: (cover, id, now) => {
        if (!uid) { const e = dc('identifier').find(d => d.id === 'typeset-id') || add('identifier', id); e.id = 'typeset-id'; e.textContent = id; }
        const put = (attribute, value, set) => {
          let m = all(meta, 'meta').find(e => e.getAttribute(attribute) === value && !e.hasAttribute('refines'));
          if (!m) { m = opf.createElementNS(OPF, 'meta'); m.setAttribute(attribute, value); meta.append(m, '\n'); }
          set(m);
        };
        put('name', 'cover', m => m.setAttribute('content', cover));
        if (version === '3.0') put('property', 'dcterms:modified', m => { m.textContent = now.toISOString().slice(0, 19) + 'Z'; });
        return new XMLSerializer().serializeToString(meta).replace(/<(\/?)opf:/g, '<$1');   // the default namespace, and what readers expect
      },
    };
  }

  // The title that the metadata marks as the subtitle, if there is one.
  function findSubtitle(metadata) {
    const mark = all(metadata, 'meta').find(m => m.getAttribute('property') === 'title-type' && clean(m.textContent) === 'subtitle');
    return mark && all(metadata, 'title').find(t => t.id && mark.getAttribute('refines') === '#' + t.id);
  }

  // The book's own cover, as {ending, data, type}, or null if it has none.
  async function findCover({ opf, opfName, types, files, text }) {
    const items = all(opf, 'item'), isPicture = (name) => files.has(name) && /^image\//.test(types.get(name) || '');
    const path = (i) => i && resolve(opfName, i.getAttribute('href') || '')[0];
    const named = all(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content');
    let name = [
      path(items.find(i => /(?:^|\s)cover-image(?:\s|$)/.test(i.getAttribute('properties') || ''))),
      named && path(items.find(i => i.getAttribute('id') === named)), named && resolve(opfName, named)[0],
    ].find(n => n && isPicture(n));
    if (!name) {   // the picture on the cover page
      const guide = all(opf, 'reference').find(r => /^cover/i.test(r.getAttribute('type') || ''));
      const file = [path(guide), named && path(items.find(i => i.getAttribute('id') === named))].find(n => n && files.has(n));
      const img = file && [...parsePage(await text(file)).querySelectorAll('img, image')][0];
      const href = img && (img.getAttribute('src') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || img.getAttribute('href') || img.getAttribute('xlink:href'));
      if (href && isPicture(resolve(file, href)[0])) name = resolve(file, href)[0];
    }
    name ||= items.map(path).find(n => isPicture(n) && /(?:^|[^a-z])cover(?![a-z])[^/]*$/i.test(n));
    if (!name) return null;
    return { ending: (name.match(/\.(\w{1,5})$/)?.[1] || 'img').toLowerCase(), data: await files.get(name)(), type: types.get(name) };
  }

  // Takes chapters out of the book as they are, with their pictures, fonts and styles.
  function createKeeper(book) {
    const names = new Map(), sheets = new Map(), XLINK = 'http://www.w3.org/1999/xlink';
    let locked;   // files the book scrambles, which are fonts

    async function resource(name, files) {
      if (!locked) {
        locked = new Set();
        if (book.files.has('META-INF/encryption.xml')) {
          const doc = new DOMParser().parseFromString(await book.text('META-INF/encryption.xml'), 'application/xml');
          for (const c of all(doc, 'CipherReference')) locked.add(resolve('', c.getAttribute('URI') || '')[0]);
        }
      }
      if (!book.files.has(name) || locked.has(name)) return null;
      if (!names.has(name)) {
        const ending = (name.match(/\.(\w{1,5})$/)?.[1] || 'bin').toLowerCase();
        names.set(name, { name: `original-${names.size + 1}.${ending}`, data: await book.files.get(name)(), type: book.types.get(name) || 'application/octet-stream' });
      }
      files.add(names.get(name));
      return names.get(name).name;
    }

    async function replaceAll(text, pattern, by) {
      const found = await Promise.all([...text.matchAll(pattern)].map(m => by(...m)));
      return text.replace(pattern, () => found.shift());
    }
    const URLS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*))\s*\)/gi;
    const urls = (css, from, files) => replaceAll(css, URLS, async (m, a, b, c) => {
      const href = (a ?? b ?? c).trim();
      if (/^data:/i.test(href)) return m;
      const name = /^[a-z][\w+.-]*:|^\/\//i.test(href) ? null : await resource(resolve(from, href)[0], files);
      return name ? `url("${name}")` : 'none';
    });
    async function sheet(css, from, files, seen = []) {
      css = await replaceAll(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi, async (m, href) => {
        const name = resolve(from, href)[0];
        return book.files.has(name) && !seen.includes(name) ? sheet(await book.text(name), name, files, [...seen, name]) : '';
      });
      return urls(css, from, files);
    }

    // The rules, for the elements inside .scope only; that element stands for the body.
    function limit(css, scope) {
      const parsed = new CSSStyleSheet();
      parsed.replaceSync(css);
      const one = (s) => {
        const inside = s.trim().replace(/^(?:html|:root)(?![\w-])[^\s>]*\s*>?\s*(?=\S)/i, '');
        if (/^(?:html|:root)(?![\w-])/i.test(inside)) return `.${scope}`;
        return /^body(?![\w-])/i.test(inside) ? inside.replace(/^body/i, `.${scope}`) : `.${scope} ${inside}`;
      };
      const write = (rules) => [...rules].map((r) => {
        if (r instanceof CSSStyleRule) return `${r.selectorText.split(/,(?![^(]*\))/).map(one).join(', ')} { ${r.style.cssText} }\n`;
        if (r instanceof CSSFontFaceRule) return r.cssText + '\n';
        return r instanceof CSSGroupingRule && !(r instanceof (root.CSSPageRule || Function)) ? `${r.cssText.slice(0, r.cssText.indexOf('{'))}{\n${write(r.cssRules)}}\n` : '';
      }).join('');
      return write(parsed.cssRules);
    }

    const blank = (n) => !n.textContent.trim() && !(n.nodeType === 1 && (/^(?:img|svg|hr|br)$/.test(n.localName) || n.querySelector('img, svg, hr, br')));
    // Out of all the elements that begin with the node.
    function outermost(node, body) {
      for (;;) {
        for (let s = node.previousSibling; s; s = s.previousSibling) if (s.nodeType !== 8 && !blank(s)) return node;
        if (node.parentNode === body) return node;
        node = node.parentNode;
      }
    }

    // One file's part of a chapter, as {html, css}.
    async function cut(name, page, from, to, files) {
      const { body } = page, range = page.createRange(), wrap = page.createElementNS('http://www.w3.org/1999/xhtml', 'div');
      range.selectNodeContents(body);
      if (from) range.setStartBefore(outermost(from, body));
      if (to) range.setEndBefore(outermost(to, body));
      let part = range.cloneContents(), above = range.commonAncestorContainer;
      for (; above !== body; above = above.parentNode) {
        if (above.nodeType !== 1) continue;
        const copy = above.cloneNode(false);
        copy.append(part);
        part = copy;
      }
      wrap.append(part);

      let css = '';
      for (const e of page.querySelectorAll('link[rel~="stylesheet"], style')) {
        if (e.localName === 'style') { css += await sheet(e.textContent, name, files) + '\n'; continue; }
        const file = resolve(name, e.getAttribute('href') || '')[0];
        if (book.files.has(file)) css += await sheet(await book.text(file), file, files) + '\n';
      }
      if (!sheets.has(css)) {
        const scope = `original-${sheets.size + 1}`;
        sheets.set(css, { scope, file: { name: `${scope}.css`, data: limit(css, scope), type: 'text/css' } });
      }
      const { scope, file } = sheets.get(css);
      files.add(file);
      for (const a of body.attributes) if (/^(?:id|style|dir|lang)$/.test(a.name)) wrap.setAttribute(a.name, a.value);
      wrap.className = `${scope} ${body.getAttribute('class') || ''}`.trim();
      const lang = [body, page.documentElement].map(e => e.getAttribute('lang') || e.getAttribute('xml:lang')).find(Boolean);
      if (lang) wrap.setAttribute('lang', lang);

      // no scripts, and nothing from outside the book
      for (const e of wrap.querySelectorAll('script,style,link,meta,base,iframe,object,embed,video,audio,source,form')) e.remove();
      const ids = new Set([...wrap.querySelectorAll('[id], a[name]')].flatMap(e => [e.id, e.getAttribute('name')]));
      for (const e of [wrap, ...wrap.querySelectorAll('*')]) {
        for (const a of [...e.attributes]) {
          if (/^on|^srcset$/i.test(a.name) || (a.name.includes(':') && !a.namespaceURI && !/^epub:/.test(a.name))) e.removeAttributeNode(a);
        }
        if (e.hasAttribute('style')) e.setAttribute('style', await urls(e.getAttribute('style'), name, files));
        if (e.localName === 'a') {
          for (const a of [...e.attributes].filter(t => t.localName === 'href')) {
            const [target, id] = resolve(name, a.value);
            if (/^(?:https?|mailto):/i.test(a.value)) continue;
            if (target === name && id && ids.has(id)) a.value = '#' + encodeURIComponent(id); else e.removeAttributeNode(a);
          }
        } else if (/^(?:img|image)$/.test(e.localName)) {
          const a = e.getAttributeNode('src') || e.getAttributeNodeNS(XLINK, 'href') || e.getAttributeNode('href');
          if (a && /^data:/i.test(a.value)) continue;
          const picture = a && !/^[a-z][\w+.-]*:|^\/\//i.test(a.value) && await resource(resolve(name, a.value)[0], files);
          if (picture) a.value = picture; else e.remove();
        }
      }
      return { html: new XMLSerializer().serializeToString(wrap), css: file.name };
    }

    return async ({ first, last, from, to }) => {
      const files = new Set(), pages = [];
      for (let i = first; i <= last; i++) {
        pages.push(await cut(book.spine[i], book.pages[i], i === first ? from : null, i === last ? to : null, files));
      }
      return { pages, files: [...files] };
    };
  }

  // The poems of an EPUB (an ArrayBuffer). split(mode) divides it again, keep(place) gives a
  // chapter as it was, metadata(title, subtitle, poet) the book's, and picture is its cover; all are for epub.js.
  async function readEpub(buffer, onProgress) {
    const book = await openBook(buffer), found = await layOut(book, onProgress);
    // the poet's name below each title is not a line of the poem: epub.js adds it again
    const isPoet = (l) => !!book.author && same(l.text.replace(/^by\s+/i, ''), book.author) && !(l.heading || l.toc || l.hr || l.pageBreak || l.file);
    const lines = found.filter(l => !isPoet(l));
    return {
      title: book.title, subtitle: clean(findSubtitle(book.opf)?.textContent || ''), author: book.author, picture: await findCover(book), keep: createKeeper(book), metadata: (title, subtitle, author) => keepMetadata(book.opf, title, subtitle, author),
      split: (mode) => split(lines, mode).map(p => ({ ...p, author: book.author })),
    };
  }

  root.PoetryImport = { readEpub, MODES };
})(self);
