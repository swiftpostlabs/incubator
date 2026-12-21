# features/gifts - Agent Guide

The gift tracker's data, rules, and statistics. It adds to `app/gift-tracker/AGENTS.md`.

- `StoredGiftData` in `types.ts` is everything the page saves: a pool of `items` (never deleted;
  only an unnamed item no card links is dropped) and cards whose `links` point to items. The app
  works on `GiftData`, the same data with each card's options built from its links
  (`resolveGiftData` in `services/pool.ts`), and saves changes with `storeGiftData`, which sends
  each field to its owner: the item (title, category, researched, links, notes, variants'
  descriptions) or the link (tick, chosen variant, price, qty, scores, status, dates, assignees,
  `personNotes`, `labels`). Only link prices count, so editing an item never changes another card's
  spending. Delivery works the same way: the item and its variants list ways to get the gift
  (`deliveries`), and the link copies the picked one's `deliveryId` and `deliveryCost`, which
  `getCost` adds once. `labels` come from the fixed `labelKeys`, which the AI exchange lists too; a
  copy starts without them, as without `personNotes`.
  An option keeps its item's `itemId` when copied, duplicated or grouped, so the item is shared; a
  card links an item at most once. Item ids made from older data are named after card and option,
  so two devices upgrading the same data agree.
- `parseGiftData` is the only way in: it
  accepts the current shape, older saves, and backups of the original app (v43). It returns null when
  a list, name, or id is missing or damaged, or `schemaVersion` is newer than the page, and gives
  details such as a price a default. A new field needs a default there and a test that older data
  still loads.
- Saved data carries `schemaVersion`. When older pages would drop or misread a change, raise
  `GIFT_SCHEMA_VERSION` and add a step under the new number in `parseGiftData.ts`, with a test that
  data of the version before still loads. Steps up to 7 are in `migrations`; version 8 builds the
  pool from parsed version 7 data; versions 9 and 10 add fields with defaults (`distinctFrom`;
  delivery lists and picks).
  Drive's file version is the same number.
- `services/` holds pure functions from `GiftData` to new `GiftData`; `hooks/useGifts.ts` only
  exposes them as actions. Never change data in place: Undo and Drive sync keep earlier copies.
- Given gifts are `ideas` under a recipient, and only selected ones count as spending.
- An idea has a list of `links` and Markdown `notes`, and may stand for several `variants` (brands,
  models). Variants have the idea's own fields too (`sharedFieldKeys`: price, qty, likelihood, dates,
  rejection…), and the chosen variant's are the idea's. Change ideas through `updateIdea`,
  `chooseVariant` or `applyIdeaChanges`, which keep the two in step both ways, so statistics read the
  idea alone. A new variant starts with the idea's `describingFieldKeys` (`createVariant`); what
  happened to an item (bought, rejected, enjoyed) is never copied to another. Change assignees with
  `mapAssignees`, which covers the variants. Received
  gifts are in `received`, have no price, and never count as spending. The CSV covers given gifts.
- A year's budget is an estimate, the sum of that year's card budgets (`targetBudget`), plus the
  user's change to it in `budgetOffsets`. Store only the change, and read the limit with
  `getYearBudget`, so it follows the cards; no change means the plain estimate.
- `household` is "us": the names a received gift can go to. Removing a name keeps its gifts.
- Names identify people. Use `isSameName` and `cleanNames` when adding or matching one, so "ada" and
  "Ada" do not become two people. After that, lists and filters compare the stored name exactly.
- Forming or dismissing a group never changes the total spent.
- A form saves only the fields it changed (`getChanges`), because another tab or device may have
  edited the rest meanwhile.
- `services/mergeRules.ts` decides how two devices' changes merge. It merges the copies as options
  (resolved), so a conflict names an option's field, and saves the result into items and links.
  Items themselves merge field by field from the side that changed them (both changed: this
  device's), so a merge on the items page reaches every device. It matches a person or gift that
  both added separately, and keeps cards that were regrouped on one device and changed on the other
  from one side only, so no gift counts twice. Give entries of a new list an `id`, and list a field
  that is one choice under `whole`.
- Ideas keep their ids when a group is formed or dismissed; parts of a shared one are named after it
  (`getSourceId`). Merging relies on that.
- `services/aiExchange.ts` is the shape options take to and from an AI chat. It refers to options,
  variants and themes by id, because titles change; a title or theme name is only a fallback match.
  It never holds the person's name, and their notes (and `personNotes`) only when ticked. When an
  idea gains a field an AI could fill, add it to `AI_FORMAT`, `toAiData`, and `AiOptionSchema`.
- `statistics/` computes and the components draw. Keep calculations out of the components.
- Modules that the tests load import each other with the `.ts` extension, because Node runs them
  directly.
