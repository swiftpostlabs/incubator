# Google Drive sync

Keeps one page's data in step with a hidden file in the user's own Google Drive, so they can use it
on several devices. The data always stays in the browser as well; without Drive the page works as
before.

## Use it in a page

```tsx
const format: SyncFormat<Notes> = {
  fileName: 'notes.json', // one file per subproject
  version: 1,
  parse: parseNotes, // returns null for anything that is not valid
  isEmpty: (notes) => notes.length === 0,
};

const drive = useDriveSync({
  clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  format, // a constant outside the component
  data,
  isReady: isLoaded,
  wasStored, // these two come from usePersistedState
  isSaved: !hasSaveError,
  onRemoteData: (notes) => setData(() => notes), // returns whether it was stored
});
```

The page supplies the buttons; `gift-tracker/components/DriveControl.tsx` is an example. Call
`prepare()` before the user can press Connect, and `connect()` directly in the click, or the browser
blocks Google's window.

## How a page should present it

Drive is the main way to load and save, in every page that uses this feature:

- Put the Drive button first. Keep backup and restore from local files, and other occasional
  settings, in a sidebar.
- On an empty page, or when the connection has lapsed, invite the user to load from Drive.
- While connected, every change saves by itself. Do not add a Save button.
- Ask before an action that replaces or deletes a lot. Say that it also changes the Drive copy when
  `isConnected` is true, and call `acceptDeletion()` before deleting everything.
- Do not offer Undo for data that came from Drive: it would take back other devices' changes.

## What it guarantees

- It compares this device and Drive with the copy they last agreed on. One side changed: that side
  wins. Both changed: the user chooses, and nothing is written until then. If Drive changes again
  before the answer, the question is asked again.
- A page without data never empties a Drive file that has some unless the user agrees.
- The last sync is recorded only once this device has stored the same data, and it stops counting
  when that data is missing after a reload.
- A save that failed is tried again when the connection returns.
- Connecting and disconnecting apply to every open tab of the page. Disconnecting deletes the token
  here; the permission stays in the user's Google account until they remove it there.
- A Drive file that it cannot read, or that a newer version of the page wrote, is never overwritten.
  Raise `version` when older pages would lose or misread new data.
- Google's access token lasts about an hour. It is kept in the browser until then, so a reload stays
  connected; afterwards it takes one click, because renewing it needs a server. Other pages on the
  same origin can read the token, which only opens the app's hidden Drive folder.

Drive has no way to refuse a write based on an old copy, so two devices that save within the same
second or so can still overwrite each other.

## Set up the client ID

Create an OAuth client of type "Web application" in the Google Cloud console, with the Drive API
enabled, the `drive.appdata` scope, and the site's address and `http://localhost:3000` as authorized
JavaScript origins. Only the client ID is needed, never the client secret. The ID is public: it ends
up in the page.

- Locally: set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in the environment of `yarn dev`.
- On GitHub: add a repository **variable** with the same name; the build workflow passes it on.

Without an ID, `isAvailable` is false and the page hides its Drive button.
