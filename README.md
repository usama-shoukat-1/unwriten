# THE UNWRITTEN

A private, expandable personal archive — photographs, memories, writing, a timeline and the things still to come — with a **built-in visual editor**. You can redesign the whole site without touching code.

Dark, editorial, quiet by design. Everything is yours: no accounts required, no analytics, no external service unless you choose to connect one.

---

## Quick start

### Windows (the easy way)

1. Install [Node.js LTS](https://nodejs.org) if it is not already installed.
2. Double-click **`START-WEBSITE.bat`** in this folder.
3. The first run installs dependencies; then your browser opens at `http://localhost:5173`.
4. Leave the black window open while you use the site. Close it (or press `Ctrl+C`) to stop.

### Any platform (terminal)

```bash
npm install
npm run dev
```

Open the address shown in the terminal (normally `http://localhost:5173`).

### First run

The first visit offers three ways in:

- **Start editing** — an empty archive that is yours from the first word.
- **Start with sample content** — a small example archive (photographs included) that shows the design at work; remove it in one click later.
- **Import or recover old data** — bring in an old backup or data from the previous version of this site.

Nothing is written to storage until you press **Save** in the editor, so looking around costs nothing.

### Production build

```bash
npm run build      # writes dist/
npm run preview    # serves dist/ locally
```

The build is fully static and uses relative asset paths, so it can be hosted at a domain root **or** a sub-path.

---

## Two ways to store your archive

| | Local mode (default) | Cloud mode (Supabase) |
|---|---|---|
| Setup | none | free Supabase project + `.env` |
| Where entries live | this browser (IndexedDB + a localStorage mirror) | your Supabase database |
| Where photographs live | `public/images/` on your disk (relative paths) | Supabase Storage |
| Works on several devices | no | yes |
| Editing protection | the device itself | sign-in + Row Level Security |
| Cost | free | within Supabase's free tier for a personal archive (check current limits) |

**Local mode is a complete product, not a demo.** Nothing is uploaded anywhere. The trade-off: clearing browser site data, using a different browser, or using private/incognito windows means a different archive. Export a backup regularly — or connect Supabase.

### Where photographs live

Every photograph you add is compressed to WebP in the browser (2400px long edge, plus a 720px thumbnail) and then **written into `public/images/` in this project**:

```
public/images/northern-light-mxri0a1-4f9c2e.webp        ← the photograph
public/images/northern-light-mxri0a1-4f9c2e-thumb.webp  ← the grid thumbnail
```

The site document stores that file as a **relative path** (`images/northern-light-…webp`), which is what the pages render, so the same path works on localhost, at a domain root, under a GitHub Pages sub-path, and in `dist/`.

How it works, plainly:

- A browser running a static site cannot create files by itself. The upload used to end up in IndexedDB only — which is why nothing appeared in the project folder.
- `scripts/local-images-plugin.mjs` adds a tiny endpoint (`POST /api/images`) to the Vite dev server and to `vite preview`. It writes the compressed file to `public/images/`, refuses anything that is not a real image (magic-byte check), sanitises the file name, and can delete a file again (`DELETE /api/images/<file>`).
- The same plugin serves `GET /images/<file>` straight from disk, *before* Vite's static handler. Vite caches the public directory when it starts, so a photograph written a second ago would otherwise be answered with `index.html` and appear broken until a restart. Now an upload shows up in the same breath as the save.
- `src/services/localImages.js` is the browser side. If the endpoint is not there, it quietly returns nothing and the app keeps working exactly as before.
- The media record (`id`, `path`, `thumbPath`, dimensions) is stored with your content in IndexedDB, so the reference survives a refresh; the bytes on disk survive a dev-server restart, a rebuild and a `git push`.
- `npm run build` copies `public/` into `dist/`, so `dist/images/…` ships with the site.
- Removing a photograph permanently from **Archive → storage cleanup** also deletes its file, so `public/images/` does not collect orphans.
- Backups include the relative paths; restoring one reuses the file already in the folder instead of duplicating it.

**Commit `public/images/` with the rest of the project** — it is not ignored, and that is what keeps the photographs under git.

If you open `dist/index.html` from a USB stick, or deploy to GitHub Pages, there is no server to write to: uploads then stay in the browser (IndexedDB) and the upload toast says so. The archive still works; only new files cannot be added to the folder remotely. Add photographs while running `npm run dev`, then rebuild.

Switching modes is safe: configure Supabase, then use **Archive → Import a backup** (or **Recover the previous version**) to bring local content into the cloud document.

---

## The visual editor

Press **Edit** (bottom-left, or in the header) to enter Edit Mode. The site stays visible and editable in place — there is no separate dashboard.

- **Canvas** — click any heading, subtitle or paragraph and type. Hover a section for its toolbar: edit, move, duplicate, hide, delete. Drag ⠿ to reorder sections.
- **Design tab** — site name and subtitle, theme presets, colours, typography (fonts, sizes, scale, line height, letter spacing, alignment, weights), content width, section spacing, radius, borders, shadows, grain, vignette, hover behaviour, animation controls. Changes appear immediately.
- **Sections tab** — reorder, rename, hide, duplicate or delete sections; edit each page's address (slug) and navigation label.
- **Archive tab** — albums and photographs, memories, writing, Someday notes, journey chapters, backup tools, unused-file cleanup, sample content.
- **Footer tab** — footer headline, note, copyright and extra links.
- **Section settings** (right panel) — heading and description, type-specific options, container width, columns, gap, image aspect, background colour or image, visibility, and (for custom sections) the block editor.
- **Preview** — hides every editing control and shows exactly what visitors see. Press `Esc` to return.
- **Save / Discard** — changes are a draft until you save. **Undo/Redo** cover the whole editing session. Leaving with unsaved changes asks first.

Keyboard: `Ctrl/⌘ + S` save · `Ctrl/⌘ + Z` undo · `Ctrl/⌘ + Shift + Z` redo · `Esc` leave preview.

Nothing in the editor is decorative: every control writes to the content document and is stored.

---

## What you can build

**Gallery** — as many albums as you like. Each album has a title, subtitle, description, cover, categories, tags and its own layout (editorial grid, masonry, classic grid, asymmetric collage, full-width). Photographs support captions, dates, locations, alt text, replacement, reordering, bulk selection and deletion. Drag files straight onto the upload area; multiple selection is supported. Fullscreen viewer has keyboard navigation, thumbnails, slideshow and swipe. Large albums render progressively (60 photographs at a time) with lazy-loaded thumbnails.

**Memories — a personal visual diary.** A memory is a page, not an album. Each one has a cover photograph, its own title, date (and/or a date written in words), place, a short line for the archive and a full story. Between the photographs you can write paragraphs, and every photograph is given its own weight on the page: **Full** (edge to edge), **Wide**, **Half** (two side by side), **Third** (three in a row) or **Portrait** (narrow, set to one side, alternating left and right). Photographs carry their own caption, date and place, which are printed under them as plates. Drag the handle to reorder anything; the page is saved exactly as composed. Each memory ends with earlier/later navigation, so the archive reads like a diary.

The archive itself is an editorial mosaic: every memory takes a different width, crop and vertical offset, with its number, date, title, one paragraph and its facts — deliberately not a grid of equal tiles. A memory with no arrangement written for it still gets a designed rhythm from its photographs, so older memories open as properly composed pages.

The **Memory Studio** (Memories → New memory / Edit) is one screen: the page composer on the left (multi-file upload or photographs from the library, cover selection, caption and alt text per photograph, paragraph blocks between photographs, per-photograph size, drag-and-drop order) and the writing on the right (title, date, place, card line, rich-text story, page rhythm, visibility, featured flag, tags). Duplicate and delete live here and in the archive list. Nothing is templated: no categories, no preset titles, no fixed number of entries.

**Thoughts** — long-form writing with a real (small) rich-text toolbar, subtitle, date, category, tags, attached photographs and an editorial reading layout with previous/next navigation. Search and tag filters.

**The Journey** — timeline chapters written by hand: title, subtitle, date, date label, location, description, past/present/future status, photographs and linked memories. Chapters can be reordered. The timeline can also be generated automatically from memories, or show manual chapters plus automatic year-by-year entries.

**Someday — a notebook of things still to come.** The page is a bound page, not a form: an open list of numbered lines, each with a tick box, a title you can edit by clicking it, a short reason, a category, a target date, a priority and a quiet progress hairline. In Edit Mode a write-ahead line sits under the list — type an intention, press **Enter**, and it becomes the next line in the notebook.

Tick a note and the ink draws across it, it fades, and it files itself into the **Done** drawer at the foot of the page; the toast offers **Undo** for a few seconds, so a mis-tick costs nothing. Open the drawer and tick again to put a note back on the list exactly as it was (its progress is remembered, not reset). Titles are editable in place, `⋯` opens the whole note (reason, category, target date, priority, how far along, filed state, delete) and `×` tears a note out — also undoable. The header carries the open count and a hairline meter of what has been filed; the footer remembers when something was last filed.

Nothing is predefined: no categories, no fixed number of notes, no required fields beyond the title. The Archive tab lists the same notes with reordering, and the section settings can hide progress or the done drawer.

**Custom sections** — the site is not limited to the built-in sections. Add a section of type *Custom section* and build it from blocks: heading, rich text, image, gallery, video, quote, cards, button, separator, embedded link. Blocks can be added, reordered, duplicated, edited and deleted. Every block and every section has its own layout, width and styling. New sections automatically get a page and a navigation entry — no code required.

**Navigation and footer** — labels, order, visibility and slugs are all editable, and custom sections join the navigation like any other.

---

## Design system

Colour, type, spacing and motion are tokens stored in the document, not in the stylesheet. Four presets (Editorial Noir, Warm Archive, Gallery Paper, Midnight Cinema) are starting points; every token can then be changed individually.

Fonts available: Playfair Display, Fraunces, Cormorant Garamond, Libre Baskerville, DM Sans, Inter and DM Mono (loaded from Google Fonts).

Animation is written in CSS, not shipped as a library: a staggered hero entrance, scroll-triggered section and heading reveals, portrait fade-ins, a slow drift on hero and background photographs, image zoom on hover, navigation underline sweeps, page transitions, modal and viewer transitions and a slideshow. Intensity is adjustable (subtle / balanced / cinematic).

**Nothing depends on animation to be readable.** Content is visible by default; it is hidden for a reveal only after the app has confirmed that `IntersectionObserver` exists, and reveals trigger on any intersection (never a percentage of a very tall section). With reduced motion, a missing observer or JavaScript that fails, the archive simply renders in its final state.

The default rhythm is compact — 80px between sections on desktop, scaled down on phones — and the Design panel's *Space between sections* slider changes the real distance. Documents saved before this revision are tightened once (128 → 80) the first time they load; nothing else in them changes.

---

## Your data, and how not to lose it

### Backups

**Archive → Backup, import and recovery**

- **Full archive (.json)** — every entry **and** every photograph (embedded), restorable on another computer.
- **Entries only** — a small JSON file of the text content.

### Importing

The importer accepts:

1. a full backup made by this version,
2. a raw content document,
3. an old `moments / thoughts / goals / photos` JSON backup from the previous version of THE UNWRITTEN.

You choose **Add to archive** (safe merge, keeps your current design) or **Replace archive** (confirmed first).

### Recovering the previous version

If you used the earlier THE UNWRITTEN, the editor can look through this browser for its data. Because key names varied between versions, entries are recognised **by their shape**, not by a fixed key. The recovery:

- scans `localStorage` for entry-like or photograph-like values,
- scans other IndexedDB databases for image blobs and data URLs,
- converts old *moments* into *memories*, keeping every photograph and linking the ones that belonged together,
- keeps unattached photographs in a **Recovered photographs** album so nothing is lost,
- preserves thoughts, goals, categories, tags, dates and places,
- writes a snapshot of everything it found into `localStorage` (`unwritten:legacy-snapshot:*`) before importing,
- **never deletes or overwrites** old data, and merges by id so running it twice does not duplicate entries.

After recovering, check the Gallery and Memories, then make a full backup. Old browser data is left untouched; clear it yourself once you are satisfied.

### Safety rules built into the app

- Destructive actions (delete section/album/memory/note/chapter, replace archive, discard changes, delete unused files) always ask for confirmation; notes on the Someday page can also be undone from the toast.
- Deleting a photograph from an album does not delete the file from the media library.
- A crash-safe copy of the text document is also kept in `localStorage`.
- Imports merge by id; existing items are never overwritten by a merge.

---

## Supabase setup (optional, for multi-device)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and run it. This creates the tables, the public media bucket, the admin allow-list and **Row Level Security** policies.
3. Create your login in **Authentication → Users → Add user** (set a password; confirm the email if confirmation is enabled).
4. Make that user an admin:

   ```sql
   insert into public.unwritten_admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com'
   on conflict (user_id) do nothing;
   ```

5. Copy `.env.example` to `.env` and fill in:

   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

6. Restart `npm run dev`. The site now reads published content from Supabase. Use **Owner sign in** to edit.

**Security:** the anon key is public by design; writes are blocked by RLS unless the signed-in user is in `unwritten_admins`. A **service-role key is never used in the frontend** — do not add one to `.env`.

Visitors always see the last saved content. Unauthenticated visitors get a read-only site; the Edit controls are not offered to them.

**Realistic limits:** photographs are compressed to at most 2400px (WebP) and thumbnails to 720px, but a large archive still consumes real storage. Supabase's free tier includes a storage allowance and egress quota that a very large archive can exceed; check your project's current plan limits. Nothing here is unlimited — the app simply keeps files small and loads them lazily.

---

## Deployment

The build is a static bundle — any host works.

**GitHub Pages:** build, then publish the built folder to a `gh-pages` branch:

```bash
npm run build
npx gh-pages -d dist
```

Then choose *Settings → Pages → Source: Deploy from a branch → gh-pages / root*. Routing is hash-based (`/#/s/gallery`), so no 404 rewrites are needed. (If you prefer Actions, add a Pages workflow yourself — this repository's automation token deliberately does not ship one.)

**Netlify / Vercel / Cloudflare Pages:** build command `npm run build`, publish directory `dist`. Add the `VITE_SUPABASE_*` variables in the host's environment settings if you use cloud mode.

**Any web server:** upload the contents of `dist/`.

Keep `.env` out of Git (it is ignored); `.env.example` documents the variables.

---

## Project structure

```
src/
  App.jsx                 routing, providers, first-run experience
  components/
    common/               buttons, fields, modal, confirm, image, editable text
    navigation/           header, footer, page header
    sections/             hero, gallery, memories, thoughts, journey, someday,
                          blocks + section shell/list renderer
    media/                photo collection, lightbox
  features/
    editor/               editor shell, panels, section settings, block editor,
                          rich text, image field, managers modal
    gallery/              album manager + album editor
    memories/             memory manager + memory editor
    thoughts/             thought manager + thought editor
    goals/                goal manager/editor
    journey/              chapter manager/editor
    media/                media picker, upload queue, photo manager
    backup/               backup / import / recovery dialog
    auth/                 owner sign-in
  model/                  content schema, factories, selectors, sample content
  pages/                  home, section, album, memory, thought, not found
  services/               IndexedDB, media pipeline, storage adapters,
                          migration, backup, media URL resolution
  state/                  archive provider, editor provider, toasts, theme
  styles/                 base, site and editor stylesheets
  lib/                    router, hooks, formatting, sanitising, ids
public/images/            photographs written by the dev server (committed)
public/sample/            the example photographs shipped with the app
scripts/                  data/layout/image tests, local image endpoint,
                          jsdom smoke test
supabase/schema.sql       database, storage and RLS setup
```

The whole site is one JSON document (`schema: 3`): design tokens, navigation, sections, albums, memories, thoughts, goals and chapters. Photographs are referenced by `mediaId`; each media id resolves to a relative file path in `public/images/` (or to the blob in IndexedDB / Supabase Storage in the other modes), keeping the document small and saves fast. Section rendering is data-driven — a new section type needs a schema default and one renderer entry, never a hardcoded page.

---

## Scripts

```bash
npm run dev       # development server
npm run build     # production build
npm run preview   # preview the production build
npm test          # data-layer tests (schema, migration, merge, selectors)
npm run layout    # editor layout guards (drawer flex/scroll contract)
npm run images    # local image endpoint tests (writing, sniffing, deleting)
npm run smoke     # full app smoke test in jsdom + fake IndexedDB
npm run check     # build + data tests + layout guards + image tests + smoke
```

`npm test` covers the data layer (23 assertions: schema normalisation, legacy shapes, merge safety, selectors, count pluralisation, the one-time rhythm revision). `npm run layout` guards the editor's drawer CSS contract (9 assertions: the settings body is a scrolling flex column with `min-height: 0`, cards never clip their own content or pin a height, the accordion reveal animates opacity only, drawer widths at every breakpoint). `npm run images` starts the real upload endpoint on a throwaway port and proves that an upload becomes a file on disk, that a non-image is refused, that path traversal cannot escape `public/images/`, and that deleting removes the file (11 assertions). `npm run smoke` drives the real application in jsdom with a fake IndexedDB (45 checks): rendering, Edit Mode, adding and undoing a section, live theming, inline headlines, saving, preview, every content manager, albums, a multi-photograph memory, the sample-content media pipeline, routing, a reload straight from IndexedDB and a render with no `IntersectionObserver` at all, plus every settings drawer card opening and closing on its own and all of them staying open at once, and every dedicated page stating its title once with no repeated section head inside it. Neither needs a browser, and both run in CI-friendly Node.

---

## Accessibility & performance

- All interactive controls are keyboard reachable with visible focus rings; dialogs close with `Esc` and restore focus.
- Images have `alt` fields; decorative images are hidden from screen readers.
- `prefers-reduced-motion` is honoured everywhere, independent of site settings.
- Scroll reveals are opt-in and never required: with no observer or no JavaScript the page renders fully visible.
- Empty sections are designed, not blank: a plate explains what belongs there and, in Edit Mode, opens the matching manager.
- Photographs are compressed and thumbnailed on upload; grids show thumbnails, the viewer loads full size.
- Large albums paginate progressively; the media library loads in pages of 48.
- Images fail gracefully to a calm placeholder instead of a broken-image icon.

---

## Troubleshooting

**The page is blank after copying the folder.** Run `npm install` (or use `START-WEBSITE.bat`).

**My entries disappeared.** You are probably in a different browser or profile, or site data was cleared. Local mode lives in the browser. Restore from a backup, or connect Supabase and keep data in the cloud.

**Photographs are missing but entries survived.** The text document and the media store are separate: a document restored without a full archive backup has no image files. Always use **Full archive** for portability.

**Sign in fails.** Confirm the Supabase URL/anon key are in `.env`, the SQL was run, and your user exists in `unwritten_admins`.

**The editor does not appear in cloud mode.** Sign in as the owner. Visitors intentionally see no editing controls.

**A very large upload is rejected.** Individual files are capped at 40 MB before compression — that is deliberate, to keep browser memory stable. Export and re-import large media in batches if needed.

---

## Notes on this rebuild

This repository previously contained only the project scaffold (`index.html`, `package.json`, README and an empty `npm` file) — no application source was present, so the site was rebuilt as a complete application in the requested architecture, keeping the original identity, the five original sections, the local-first workflow and the START-WEBSITE.bat entry point.

Because the old code could not be inspected directly, the migration layer detects legacy data by shape rather than by hardcoded keys, and never deletes anything. Recover, review, then export a backup.
