// Sets poems as an EPUB for CrossPoint's reader. The web page in /formatter uses this file too.
(function (root) {
  'use strict';

  // What the reader does with verse, and so how a poem is marked up:
  // - Each line is a <p> of its own, so that a line too long for the screen
  //   continues further in (negative text-indent) and the poem's own indents are
  //   margins. The negative indent also turns off the reader's first-line indent.
  // - All but a stanza's last line end in <br/> inside the <p>. It adds no line
  //   there, but stops the reader's "extra paragraph spacing" between lines.
  // - In a poem with indents of its own a line continues further in than those (.deep),
  //   or what runs over would look like one more indented line.
  // - A margin or padding is capped at 2em each, hence the split below.
  // - A paragraph of prose is an ordinary <p>, set as the reader sets other books.
  // - Each poem is its own file: it starts on a new page and is a chapter.
  const MAX_INDENT = 12;   // spaces, of 0.25em each
  const PROSE = '\u2029';  // no letter and not shown, so it does not matter elsewhere
  const STEP = 4;          // what a poem's smallest indent is reduced to, if it is wider
  const HANG = 1;
  const indentCss = Array.from({ length: MAX_INDENT - 1 }, (_, i) => {
    const em = (i + 2) * 0.25, margin = Math.min(em, 2);
    return `p.i${i + 2} { margin-left: ${margin}em;${em > margin ? ` padding-left: ${HANG + em - margin}em;` : ''} }\n`;
  }).join('');
  // What can be chosen about the poems:
  //   size     of the verse, in em
  //   stanzas  space below each stanza, in em
  //   indents  whether to keep those of the poems
  //   poets    whether each poem names its poet
  //   ornaments  which kind ends each poem, of those in ornament.js, or 'none'
  //   variants  how many different ornaments a book has at most, which its poems then take in
  //            turn, or 0 for one of its own for each poem
  //   cover    what is on the cover, of the choices in cover.js
  //   screen   width and height of the reader's screen, for the cover
  const DEFAULTS = { size: 0.88, stanzas: 0.3, indents: true, poets: true, ornaments: 'flourishes', variants: 0, cover: 'moon', screen: [480, 800] };
  const styleSheet = ({ size, stanzas, ornaments }) => `h1 { text-align: left; font-size: 1.2em; margin: 0.5em 0 0.2em 0; padding-left: ${HANG}em; text-indent: -${HANG}em; }
p { text-align: left; margin: 0; padding-left: ${HANG}em; text-indent: -${HANG}em; }
p.poet { font-style: italic; margin-bottom: 0.6em; }
p.line { font-size: ${size}em; }
div.deep { padding-left: ${HANG}em; }
.deep p.line { text-indent: -${2 * HANG}em; }
p.prose { font-size: ${size}em; text-align: justify; padding-left: 0; text-indent: 1em; }
p.end { margin-bottom: ${stanzas}em; }
p.part { font-variant: small-caps; margin: 0.3em 0 0.1em 0; }
h1.book { text-align: center; font-size: 1.6em; margin: 4em 0 1em 0; padding-left: 0; text-indent: 0; }
h1.poets { text-align: center; font-size: 1em; font-style: italic; margin: 0; padding-left: 0; text-indent: 0; }
h1.subtitle { text-align: center; font-size: 1em; font-weight: normal; margin: 0 0 0.4em 0; padding-left: 0; text-indent: 0; }
p.how { font-size: 0.88em; margin-top: 0.8em; padding-left: 0; text-indent: 0; }
${indentCss}${ornaments === 'none' ? '' : 'div.ornament { text-align: center; margin: 0.8em 0 0 0; }\n'}`;

  const escapeXml = (s) => String(s)
    .replace(/[^\t\n\r\x20-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Typewriter dashes to em dashes.
  const dashes = (s) => s.replace(/ ?(?<!-)--(?!-) ?/g, '\u2014');
  const tidy = (s) => dashes(String(s || '')).replace(/\s+/g, ' ').trim();

  // Lines (or text) to stanzas of {indent, text}: blank lines separate stanzas,
  // tabs count as 4 spaces, and an indent the whole poem shares is dropped. A line that
  // starts with PROSE is a paragraph, not a line of verse.
  function stanzas(source) {
    const lines = (Array.isArray(source) ? source : String(source).split(/\r\n?|\n/))
      .map(l => String(l).replace(/\t/g, '    ').replace(/\u00a0/g, ' ').trimEnd());
    const isProse = lines.map(l => l.startsWith(PROSE));
    const shared = Math.min(...lines.filter((l, i) => l && !isProse[i]).map(l => l.search(/\S/)));
    const out = [];
    let open = null;
    for (const [i, line] of lines.entries()) {
      if (!line) { open = null; continue; }
      if (!open) out.push(open = []);
      const indent = isProse[i] ? 0 : line.search(/\S/) - shared;
      // a single space is a slip in the source, not an indent
      open.push({ indent: indent < 2 ? 0 : indent, text: dashes(line.trim()).replace(/ {2,}/g, ' '), prose: isProse[i] });
    }
    // Books set for wide pages indent far. In proportion, so that the shape stays.
    const smallest = Math.min(...out.flat().map(l => l.indent).filter(Boolean)), scale = Math.min(1, STEP / smallest);
    for (const l of out.flat()) l.indent = Math.min(Math.round(l.indent * scale), MAX_INDENT);
    return out;
  }

  // _emphasis_ as plain-text editions mark it.
  const inline = (text) => escapeXml(text).replace(/(^|[^\w])_([^_]+)_(?!\w)/g, '$1<i>$2</i>');
  const verseLine = (l, i, all) => {
    const last = i === all.length - 1;
    if (l.prose) return `<p class="prose${last ? ' end' : ''}">${inline(l.text)}</p>\n`;
    return `<p class="line${last ? ' end' : ''}${l.indent ? ' i' + l.indent : ''}">${inline(l.text)}${last ? '' : '<br/>'}</p>\n`;
  };
  const isPart = (l) => /^(?:[IVXLC]+|\d{1,3})\.?$/.test(l.text);

  // picture is the address of the poem's ornament, if it has one.
  function poemBody(poem, { indents, poets }, picture) {
    let html = `<h1>${escapeXml(tidy(poem.title))}</h1>\n`;
    if (poets && tidy(poem.author)) html += `<p class="poet">${escapeXml(tidy(poem.author))}</p>\n`;
    const all = stanzas(poem.lines), deep = indents && all.flat().some(l => l.indent) ? ' deep' : '';
    for (let s of all) {
      if (isPart(s[0])) {   // a section number, on its own or on top of its stanza
        html += `<p class="part">${escapeXml(s[0].text)}</p>\n`;
        s = s.slice(1);
      }
      if (s.length) html += `<div class="stanza${s.every(l => l.prose) ? '' : deep}">\n${s.map(l => (indents ? l : { ...l, indent: 0 })).map(verseLine).join('')}</div>\n`;
    }
    // no text for it: the reader would print that if its pictures are turned off
    if (picture) html += `<div class="ornament"><img src="${picture}" alt=""/></div>\n`;
    return html;
  }

  // author is for library.js, on pages of poems that do not show it.
  const page = (title, body, css = 'style.css', author = '') => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="${css}"/>${author && `<meta name="author" content="${escapeXml(author)}"/>`}</head>
<body>
${body}</body>
</html>
`;

  // ---- zip --------------------------------------------------------------------

  const CRC = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(data) {
    let c = 0xFFFFFFFF;
    for (const b of data) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // The ornament of a poem, a PNG, which depends on its words only, or on its place in the
  // book if ornaments are shared; null for none.
  function ornamentOf(poem, { ornaments, variants }, place) {
    if (ornaments === 'none') return null;
    if (variants) return root.poetryOrnament.drawNumbered(ornaments, place % variants, crc32);
    const words = [tidy(poem.title), ...stanzas(poem.lines).flat().map(l => l.text)].join('\n');
    return root.poetryOrnament(ornaments, crc32(new TextEncoder().encode(words)), crc32);
  }

  // Compressed by the browser, or as it is if that is no smaller or the browser is too old.
  async function deflate(data) {
    if (!root.CompressionStream) return data;
    const small = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const out = new Uint8Array(await new Response(small).arrayBuffer());
    return out.length < data.length ? out : data;
  }

  // files: [name, text or bytes]. The first is the mimetype, which has to stay uncompressed.
  async function zip(files) {
    const enc = new TextEncoder(), local = [], central = [];
    let offset = 0, centralSize = 0;
    const record = (size, fields) => {   // fields: [offset, bytes, value]
      const b = new Uint8Array(size), v = new DataView(b.buffer);
      for (const [at, n, x] of fields) n === 4 ? v.setUint32(at, x, true) : v.setUint16(at, x, true);
      return b;
    };
    const DATE = 0x21;   // 1980-01-01, so the same poems give the same file
    const contents = files.map(([, content]) => (typeof content === 'string' ? enc.encode(content) : content));
    const packed = await Promise.all(contents.map((data, i) => (i ? deflate(data) : data)));
    for (const [i, [name]] of files.entries()) {
      const n = enc.encode(name), full = contents[i], data = packed[i], crc = crc32(full), method = data === full ? 0 : 8;
      const head = record(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x800], [8, 2, method], [12, 2, DATE], [14, 4, crc],
        [18, 4, data.length], [22, 4, full.length], [26, 2, n.length]]);
      const entry = record(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x800], [10, 2, method], [14, 2, DATE], [16, 4, crc],
        [20, 4, data.length], [24, 4, full.length], [28, 2, n.length], [42, 4, offset]]);
      local.push(head, n, data);
      central.push(entry, n);
      offset += head.length + n.length + data.length;
      centralSize += entry.length + n.length;
    }
    const end = record(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length],
      [12, 4, centralSize], [16, 4, offset]]);
    const parts = [...local, ...central, end], out = new Uint8Array(offset + centralSize + end.length);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  // {name: () => Promise<Uint8Array>} of a zip.
  function unzip(buffer) {
    const v = new DataView(buffer), names = new TextDecoder(), files = new Map();
    let end = v.byteLength - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('not an EPUB file');
    let at = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      if (v.getUint32(at, true) !== 0x02014b50) throw new Error('damaged EPUB file');
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), local = v.getUint32(at + 42, true);
      const nameLength = v.getUint16(at + 28, true);
      files.set(names.decode(new Uint8Array(buffer, at + 46, nameLength)), async () => {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = new Uint8Array(buffer, start, size);
        if (method === 0) return data;
        if (method !== 8) throw new Error('unknown compression in the EPUB');
        const out = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(out).arrayBuffer());
      });
      at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return files;
  }

  // ---- the book ---------------------------------------------------------------

  // {title, subtitle, poems: [{title, author, lines}]} to {pack, docs, cover, coverAs}: a function that
  // resolves to the bytes of an EPUB 3 (with an NCX), its spine, as [{file, size, poem}] where poem is an index of poems, its cover, a
  // PNG, and a function that draws it for another choice of cover. lines is an array of lines or one string; options are as in DEFAULTS.
  // For the formatter, a poem with `original` ({pages: [{html, css}], files: [{name, data,
  // type}]}) is put in as it is, and `source` ({version, attributes, uid, metadata}) replaces the
  // metadata, and `picture` ({ending, data, type}) the drawn cover; all come from
  // import.js, and the picture by way of picture.js.
  function typeset({ title, subtitle, poems, end = '', options, source, picture }) {
    const chosen = { ...DEFAULTS, ...options };
    if (!poems.length) throw new Error('no poems');
    const now = new Date();
    const name = tidy(title) || 'Poems', under = tidy(subtitle);   // on the cover and the title page
    const poets = [...new Set(poems.map(p => tidy(p.author)).filter(Boolean))];
    const creator = poets.length === 1 ? poets[0] : 'Various poets';
    const author = poets.length === 1 && !name.includes(creator) ? creator : '';   // on the cover
    const ornaments = [];   // as files
    const ornament = (poem, place) => {   // the name of its file
      if (chosen.ornaments === 'none') return null;
      const name = `ornament${(chosen.variants ? place % chosen.variants : place) + 1}.png`;
      if (!ornaments.some(o => o.name === name)) ornaments.push({ name, data: ornamentOf(poem, chosen, place), type: 'image/png' });
      return name;
    };
    const chapters = poems.flatMap((p, i) => {
      const doc = { file: `poem${i + 1}.xhtml`, title: tidy(p.title) || 'Untitled', poem: i, author: chosen.poets ? '' : tidy(p.author) };
      if (!p.original) {
        return [{ ...doc, body: poemBody({ ...p, title: doc.title }, chosen, ornament(p, i)) }];
      }
      // only the first page of a chapter is in the contents
      return p.original.pages.map((o, n) => ({ ...doc, ...(n && { file: `poem${i + 1}-${n + 1}.xhtml`, more: true }), body: o.html + '\n', css: o.css }));
    });
    const extra = new Map([...ornaments, ...poems.flatMap(p => p.original?.files || [])].map(f => [f.name, f]));
    const docs = [];
    if (poems.length > 1) {   // a single poem opens on the poem itself
      // all headings, as the reader's alignment setting overrules that of paragraphs
      const cover = `<h1 class="book">${escapeXml(name)}</h1>\n${under ? `<h1 class="subtitle">${escapeXml(under)}</h1>\n` : ''}<h1 class="poets">${escapeXml(poets.length <= 4 ? poets.join(', ') : creator)}</h1>\n`;
      docs.push({ file: 'title.xhtml', title: name, body: cover });
    }
    docs.push(...chapters);
    if (end) docs.push({ file: 'end.xhtml', title: 'The end', body: `<h1>The end</h1>\n<p class="how">${escapeXml(end)}</p>\n` });
    let sheet = styleSheet(chosen);
    if (poems.some(p => p.original)) {
      // The reader applies every style sheet to the whole book, so each is limited to its
      // own pages: import.js does so for the original ones.
      sheet = sheet.replace(/^(?=\S)/gm, '.typeset ');
      for (const d of docs) if (!d.css) d.body = `<div class="typeset">\n${d.body}</div>\n`;
    }
    const contents = docs.filter(d => !d.more);
    // identifies the content, so the same book keeps its reading position
    const hash = crc32(new TextEncoder().encode(name + docs.map(d => d.body).join(''))), id = 'poetry-' + hash.toString(16);
    const x = escapeXml, coverFile = `cover.${picture ? picture.ending : 'png'}`;
    const v3 = !source || source.version === '3.0', k = source ? 'typeset-' : '';   // k: the ids in the metadata are not ours
    const properties = (d) => {
      const list = d.css ? ['svg', 'math'].filter(t => new RegExp(`<(?:\\w+:)?${t}[\\s>]`).test(d.body)).map(t => (t === 'math' ? 'mathml' : t)) : [];
      return v3 && list.length ? ` properties="${list.join(' ')}"` : '';
    };
    const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" ${source ? `version="${source.version}" ${source.attributes}` : 'version="3.0" unique-identifier="id"'}>
${source ? source.metadata(`${k}cover`, id, now) : `<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${id}</dc:identifier>
<dc:title>${x(name)}</dc:title>
<dc:creator>${x(creator)}</dc:creator>
<dc:language>en</dc:language>
<meta property="dcterms:modified">${now.toISOString().slice(0, 19)}Z</meta>
<meta name="cover" content="cover"/>
</metadata>`}
<manifest>
${v3 ? `<item id="${k}nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n` : ''}<item id="${k}ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="${k}css" href="style.css" media-type="text/css"/>
<item id="${k}cover" href="${coverFile}" media-type="${x(picture ? picture.type : 'image/png')}"${v3 ? ' properties="cover-image"' : ''}/>
${[...docs.map((d, i) => `<item id="${k}d${i}" href="${d.file}" media-type="application/xhtml+xml"${properties(d)}/>`),
    ...[...extra.values()].map((f, i) => `<item id="${k}x${i}" href="${f.name}" media-type="${x(f.type)}"/>`)].join('\n')}
</manifest>
<spine toc="${k}ncx">
${docs.map((_, i) => `<itemref idref="${k}d${i}"/>`).join('\n')}
</spine>
</package>
`;
    const nav = page('Contents', `<nav epub:type="toc"><h1>Contents</h1><ol>\n${contents.map(d => `<li><a href="${d.file}">${x(d.title)}</a></li>`).join('\n')}\n</ol></nav>\n`);
    const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${x(source?.uid || id)}"/></head>
<docTitle><text>${x(name)}</text></docTitle>
<navMap>
${contents.map((d, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${x(d.title)}</text></navLabel><content src="${d.file}"/></navPoint>`).join('\n')}
</navMap>
</ncx>
`;
    const files = docs.map(d => ['OEBPS/' + d.file, page(d.title, d.body, d.css, d.author)]);
    const coverAs = (design) => root.poetryCover({ title: name, subtitle: under, author, seed: hash, date: now, design, screen: chosen.screen }, crc32);
    const cover = picture ? picture.data : coverAs(chosen.cover);
    const pack = () => zip([
      ['mimetype', 'application/epub+zip'],
      ['META-INF/container.xml', '<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'],
      ['OEBPS/content.opf', opf],
      ...(v3 ? [['OEBPS/nav.xhtml', nav]] : []),
      ['OEBPS/toc.ncx', ncx],
      ['OEBPS/style.css', sheet],
      ['OEBPS/' + coverFile, cover],
      ...files,
      ...[...extra.values()].map(f => ['OEBPS/' + f.name, f.data]),
    ]);
    const size = (text) => new TextEncoder().encode(text).length;
    return { pack, cover, coverAs, docs: docs.map((d, i) => ({ file: d.file, size: size(files[i][1]), poem: d.poem })) };
  }

  // How typeset would set one poem, as {css, html}. place is its index in the book.
  function preview(poem, options, place = 0) {
    const chosen = { ...DEFAULTS, ...options }, ornament = ornamentOf(poem, chosen, place);
    const picture = ornament && 'data:image/png;base64,' + btoa(String.fromCharCode(...ornament));
    return { css: styleSheet(chosen), html: poemBody({ ...poem, title: tidy(poem.title) || 'Untitled' }, chosen, picture) };
  }

  // A file name FAT and the reader accept, within its 100-byte limit.
  function fileName(title) {
    let s = tidy(title).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
    while (new TextEncoder().encode(s).length > 90) s = [...s].slice(0, -1).join('').trimEnd();
    return (s.replace(/[. ]+$/, '') || 'Poems') + '.epub';
  }

  root.PoetryEpub = { typeset, preview, tidy, stanzas, fileName, unzip, crc32, DEFAULTS, PROSE };
})(self);
