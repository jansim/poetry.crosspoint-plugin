# Poetry for CrossPoint

A [CrossPoint](https://github.com/crosspoint-reader/crosspoint-reader) plugin for reading poems set as
verse: every line break, indent and stanza is kept, and each poem starts on its own page.

![Covers of books the plugin made](docs/covers.png)

* **Random poems:** keeps as many as you choose on the reader for offline reading, from [PoetryDB](https://poetrydb.org) or
  from an EPUB of your own. One button swaps them for new ones.
* **Favorites:** bookmark a poem while reading, and it stays on the reader.
* **Books:** makes an EPUB from poems you search for or paste, or from an existing EPUB whose typesetting
  looks bad on a small screen, in order or shuffled.
* **Covers:** show the moon as it was when the book was made.

The [plugin's README](poetry.crosspoint-plugin/README.md) explains how to use it.

## Install

Copy the `poetry.crosspoint-plugin` folder to `/plugins/poetry` on the SD card and turn on
**Settings → Connectivity → Plugins**.

## Development

Try it in the browser with [cross-wasm](https://github.com/jansim/cross-wasm), an emulator for the reader:

* The latest version: <https://simson.io/cross-wasm/?firmware=latest&plugin=jansim/poetry.crosspoint-plugin>
* A branch: add `@` and its name to that address.
* Local changes: use **Load from folder** in its Plugins panel, and again after each change.

**Open page** in the Plugins panel then shows the plugin's web page. Taking poems out of an EPUB needs a
real reader, because the emulator's sandbox keeps the page from measuring the book's layout.

In `poetry.crosspoint-plugin/`:

* `plugin.js` is the web page, and `device.json` the list of poems on the reader itself.
* `epub.js` sets the poems and explains how the markup suits CrossPoint's layout; `cover.js` draws the cover.
* `import.js` takes poems out of an EPUB by laying it out in the browser and measuring where the lines are.
* `library.js` keeps the random poems and the favorites, which it reads from the bookmarks made on the reader.

New files must be added to `files` in `manifest.json`.

## Release

Raise `version` in `manifest.json` and publish a GitHub release with the same version as its tag, such as
`v1.7.0`. With the topic `crosspoint-plugin` on the repository, CrossPoint's
[Plugin Hub](https://github.com/crosspoint-reader/crosspoint-plugin-hub) picks it up within a few hours.
