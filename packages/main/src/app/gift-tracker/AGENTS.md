# app/gift-tracker - Agent Guide

Plans gifts for others, tracks gifts received, and shows statistics per year. It adds to
`packages/main/AGENTS.md`; read that first. For data and calculations, read
`features/gifts/AGENTS.md`.

- Each view is a route (`routes.ts`). `layout.tsx` renders `GiftTrackerShell`, which stays mounted
  between views and owns the data, the Drive connection, the selected year, and Undo. Views read it
  with `useGiftTracker()` and take no props. A new view needs a folder with a `page.tsx`, an entry in
  `routes.ts`, and a `nav` string.
- The look copies the original single-file app, so this page uses `GiftTracker.module.css` and plain
  elements instead of Elysium components. Reuse its classes and variables before adding new ones,
  and check at 390 px first.
- Drive is the main way to load and save (see the README of `google-drive-sync`). Backup, restore,
  CSV, and reset are in the settings sidebar.
- Wrap anything that deletes or merges in `runUndoable`, and ask first when it removes a lot. Data that
  arrives from Drive gets no Undo.
- Changes from two devices merge by themselves. Only a field that both changed differently is asked
  about, per item, in `ConflictDialog`. A new field needs a name there (`fieldKeys` and
  `drive.merge.fields`) and, if its value is not plain text, a case in `formatValue`.
- Raise `version` in `driveFormat` when older pages would lose new data.
- Notes are Markdown, shown with `components/Markdown.tsx`: it never renders raw HTML and keeps
  react-markdown's filter of unsafe link addresses, because notes arrive from other devices.
- Browser tests find controls by `data-testid`, never by label: labels change with the wording and the
  language. Ids are kebab-case (`person-add`), `data-name` tells repeated controls apart, and
  `data-status` on the Drive button holds its state.
- Examples in code and tests use invented people only.
