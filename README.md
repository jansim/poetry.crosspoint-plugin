# Poetry for CrossPoint

A [CrossPoint](https://github.com/crosspoint-reader/crosspoint-reader) plugin for reading poems set as
verse: every line break, indent and stanza is kept, and each poem starts on its own page.

![Covers of books the plugin made](docs/covers.png)

* **Random poems:** keeps as many as you choose on the reader for offline reading, from
  [PoetryDB](https://poetrydb.org). One button swaps them for new ones.
* **Favorites:** bookmark a poem while reading, and it stays on the reader.
* **Books:** makes an EPUB from poems you search for or paste, in order or shuffled.
* **Covers:** with a subtitle if you like. Choose between the night sky, with the moon as it was when the book was made, and flourishes, leaves or flowers that match the ornaments.

![Covers with flourishes, leaves and flowers](docs/ornamental-covers.png)
![Covers with a subtitle](docs/subtitle.png)

* **Ornaments:** each poem ends with a small one of its own, as in printed books: flourishes, leaves or flowers. You can also turn them off, or let poems share a few to keep the book small.

![Poems ending in a flourish, leaves and flowers](docs/ornaments.png)

The [plugin's README](poetry.crosspoint-plugin/README.md) explains how to use it.

## Poetry Formatter

Already have an EPUB of poems that looks bad on a small screen? The
[Poetry Formatter](https://simson.io/poetry.crosspoint-plugin/formatter/) is a web page, separate from the
plugin: put an EPUB in, choose the poems and how they are set, and download a new EPUB. It needs no reader,
and the book never leaves your browser. Prose poems stay in paragraphs. Single chapters can be left as they are, and the book's metadata is kept.
Its cover can be kept too, made to fit the screen of your reader, or replaced with one of the plugin's.

![Two poems on the reader, before and after, at its default settings](docs/formatter.png)

## Install the plugin

Copy the `poetry.crosspoint-plugin` folder to `/plugins/poetry` on the SD card and turn on
**Settings → Connectivity → Plugins**.

## Development

Try it in the browser with [cross-wasm](https://github.com/jansim/cross-wasm), an emulator for the reader:

* The latest version: <https://simson.io/cross-wasm/?firmware=latest&plugin=jansim/poetry.crosspoint-plugin>
* A branch: add `@` and its name to that address.
* Local changes: use **Load from folder** in its Plugins panel, and again after each change.

**Open page** in the Plugins panel then shows the plugin's web page.

In `poetry.crosspoint-plugin/`:

* `plugin.js` is the web page, and `device.json` the list of poems on the reader itself.
* `epub.js` sets the poems and explains how the markup suits CrossPoint's layout; `cover.js` draws the cover,
  `ornament.js` the ornaments, and `frame.js` the covers that match them.
* `library.js` keeps the random poems and the favorites, which it reads from the bookmarks made on the reader.

New files must be added to `files` in `manifest.json`.

In `formatter/`, which is not part of the plugin and not installed with it:

* `index.html`, `style.css` and `app.js` are the page.
* `import.js` takes poems out of an EPUB by laying it out in the browser and measuring where the lines are.
  It also takes out the metadata, and the chapters that are left as they are.
* `picture.js` makes the book's own cover fit the reader's screen, in black and white.

The page also uses the plugin's `epub.js`, `cover.js`, `ornament.js` and `frame.js`, by relative path. To try it, run
`python3 -m http.server` in the root of the repository and open <http://localhost:8000/formatter/>.
GitHub Pages serves it from the `main` branch (**Settings → Pages → Deploy from a branch**, `/ (root)`).

## Release

Raise `version` in `manifest.json` and publish a GitHub release with the same version as its tag, such as
`v1.7.0`. With the topic `crosspoint-plugin` on the repository, CrossPoint's
[Plugin Hub](https://github.com/crosspoint-reader/crosspoint-plugin-hub) picks it up within a few hours.
