# app/gift-tracker - Agent Guide

Plans gifts for others, tracks gifts received, and shows statistics per year. It adds to
`packages/main/AGENTS.md`; read that first. For data and calculations, read
`features/gifts/AGENTS.md`.

- Each view is a route (`routes.ts`). `layout.tsx` renders `GiftTrackerShell`, which stays mounted
  between views and owns the data, the Drive connection, the selected year, and Undo. Views read it
  with `useGiftTracker()` and take no props. A new view needs a folder with a `page.tsx`, an entry in
  `routes.ts`, and a `nav` string.
- `/gift-tracker` is the landing page; it sends anyone who has started (stored data, a Drive link,
  or the started flag) to `/gift-tracker/dashboard`. Pages in `yearPaths` keep `?year=` in step
  with the selected year, and the dashboard opens `?gift=<idea id>` in its details. Change the
  address with `window.history.replaceState`, which Next keeps in step, not by navigating. Read it
  in an effect, not while rendering: after a link inside the app, Next changes the address only once
  the new page has rendered.
- `/gift-tracker/items` ("All gifts") lists the pool: every item, on which cards it is, and adds one
  to a card of the year shown. A card opens `ItemDetailsDialog`, which edits the item's own fields
  (`actions.updateItem`), so every card that has it changes; what a card holds for its person stays
  in the dashboard's `IdeaDetailsDialog`. Both build on `components/DetailsFields.tsx`.
- Gifts are shared in a link or a file with the same content, without an account: an option, a card, or a person's cards of every
  year. `services/shareLink.ts` packs a compact copy into the address's `#` part, which never
  reaches the site, and `/gift-tracker/share` reads it. Personal details are left out unless asked
  for. The card and option ids stay, so `services/shareMerge.ts` merges a link that comes back with
  Drive's merge rules. Each device keeps the versions it sent or took in (`utils/shareVersions.ts`)
  and a link names its sender's, so the merge starts, option by option, from the newest copy both
  sides had: never from merely the last one sent. A version is only true of data that took it in:
  Undo forgets it, and restoring or resetting forgets all. Test changes here with links opened
  twice, late, out of order, in part, and after Undo; a silent loss is the failure to look for. Ids made while reading a link follow from names, never random.
- Style with Elysium components and `sx` on the page's theme, `theme.ts`: Elysium's gamut theme
  made dark, with CSS variables prefixed `gift`, so `sx` tokens such as `'primary.main'` resolve to
  them. Colours beyond the palette are in `giftColors`. Check at 390 px first,
  with one long name of each kind on screen.
- `GiftTracker.module.css` holds the original app's styles that have not moved to `sx` yet. Never
  add to it; when a component moves, delete the rules it used. Its short variables read the
  theme's, so a colour is set only in `theme.ts`.
- Drive is the main way to load and save (see the README of `google-drive-sync`). Backup, restore,
  CSV, and reset are in the settings sidebar.
- Wrap anything that deletes or merges in `runUndoable`, and ask first when it removes a lot. Data that
  arrives from Drive gets no Undo.
- Changes from two devices merge by themselves. Only a field that both changed differently is asked
  about, per item, in `ConflictDialog`. A new field needs a name there (`fieldKeys` and
  `drive.merge.fields`) and, if its value is not plain text, a case in `formatValue`.
- `driveFormat` uses `GIFT_SCHEMA_VERSION` as its version; see `features/gifts/AGENTS.md` for raising it.
- Notes are Markdown, shown with `components/Markdown.tsx`: it never renders raw HTML and keeps
  react-markdown's filter of unsafe link addresses, because notes arrive from other devices.
- Browser tests find controls by `data-testid`, never by label: labels change with the wording and the
  language. Ids are kebab-case (`person-add`), `data-name` tells repeated controls apart, and
  `data-status` on the Drive button holds its state.
- Examples in code and tests use invented people only.
