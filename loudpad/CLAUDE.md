# Loudpad

A notepad that reads aloud. Tim asked for "a notepad program that just reads aloud to you in addition to all the stuff that Notepad already does", with a choice of the Microsoft voices, for his PC and for the site.

- **`app.js`** tabs, files, menus, find, keys. Each tab has its own textarea so each keeps its own undo; change text through `insert()` or Ctrl+Z breaks.
- **`reader.js`** the voices. Pause cancels and remembers the word, because the browser's own pause sticks with online voices. Voice names and grouping are at the bottom.
- **`text.js`** encodings and cutting text into sentences (`MAX_PIECE`: long pieces make some voices stop partway).
- **Highlights** are drawn on `#mirror`, the same text laid out behind the textarea. Its font, padding and wrapping must match the textarea's exactly.
- **`?app`** hides the site bar; the installed app and Tim's desktop shortcut open that address. It is a web app rather than an .exe because Smart App Control blocks unsigned ones.
- Online voices send the text to their maker. The status bar says so; keep that.
- Unsaved text is kept in IndexedDB (`loudpad`), by the first window only. Extra windows ask before closing.
- A new file the page needs must also go in `FILES` in `sw.js`, or it is missing offline.
- Left out of Notepad's features: Markdown formatting, Copilot, right-to-left order, page setup (the print window has it).

Checks, from the repository root:

- `node loudpad/tools/check.mjs`: encodings and sentences.
- `PORT=3419 node tools/dev.mjs`, then `node loudpad/tools/play.mjs 3419 [shots folder] [--real]`: the whole app in hidden, muted Edge. `--real` adds a real on-device voice. Localhost hook: `__lp`.
- `node loudpad/tools/online.mjs 3419`: a real online voice, in a muted window off the screen.
- `python loudpad/tools/icon.py` redraws the icons.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
