# features/gifts - Agent Guide

The gift tracker's data, rules, and statistics. It adds to `app/gift-tracker/AGENTS.md`.

- `GiftData` in `types.ts` is everything the page saves. `parseGiftData` is the only way in: it
  accepts the current shape, older saves, and backups of the original app (v43). It returns null when
  a list, name, or id is missing or damaged, and gives details such as a price a default. A new field needs a default there and a test that older data still loads.
- `services/` holds pure functions from `GiftData` to new `GiftData`; `hooks/useGifts.ts` only
  exposes them as actions. Never change data in place: Undo and Drive sync keep earlier copies.
- Given gifts are `ideas` under a recipient, and only selected ones count as spending. Received
  gifts are in `received`, have no price, and never count as spending. The CSV covers given gifts.
- `household` is "us": the names a received gift can go to. Removing a name keeps its gifts.
- Names identify people. Use `isSameName` and `cleanNames` when adding or matching one, so "ada" and
  "Ada" do not become two people. After that, lists and filters compare the stored name exactly.
- Forming or dismissing a group never changes the total spent.
- A form saves only the fields it changed (`getChanges`), because another tab or device may have
  edited the rest meanwhile.
- `alignCopies` matches a person or gift that two devices added separately before their data merges.
  Give entries of a new list an `id`, or the list can only be kept or replaced as a whole.
- `statistics/` computes and the components draw. Keep calculations out of the components.
- Modules that the tests load import each other with the `.ts` extension, because Node runs them
  directly.
