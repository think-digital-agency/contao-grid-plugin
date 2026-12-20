# DECISIONS.md – Contao Grid Plugin

Bundle-level ADRs. The theme-level rationale is Design+ `CONTAO6_MIGRATION.md`
ADR-14 (which this mirrors).

## ADR-001 · Reimplement the theme's existing grid solution, don't fork it

The theme's previous grid solution was stuck on an old Contao core constraint
and pulled `menatwork/contao-multicolumnwizard-bundle` (`^5.7`, no Contao 6).
Both blocked the Contao 6 upgrade. We reimplement only what the theme uses,
with modern APIs (fragment controllers, `#[AsHook]`, `#[AsCallback]`,
`strict_types`, constructor injection).

## ADR-002 · Keep field and element-type names

`dma_simplegrid_columnsettings`, `dma_simplegrid_offsetsettings`,
`dma_simplegrid_wrapper_start`, `dma_simplegrid_wrapper_stop` are kept verbatim so
existing content needs **no migration**. The names are ugly but harmless; renaming
would mean a key-matched migration across 100–300 customer sites for no gain.

## ADR-003 · One fixed grid, `bootstrap4`-style

The theme ran a `bootstrap4`-style grid preset. That is hard-coded in
`GridConfig`; the previous solution's framework picker and its ~12 presets
are dropped. `tl_settings` does not even exist as a table in this Contao 5
setup.

## ADR-004 · Columns + offset only

DB check on the theme demo: 753 rows use column settings, 723 use offset, **0**
use push / pull / offset-right / block grid / additional-classes. Those features
and their `loadFormField` / additional-class plumbing are not ported. The columns
stay SQL-only (rollback safety) and a later migration drops them.

## ADR-005 · Own back-end widget instead of MultiColumnWizard

`GridSettingsWizard` is a `Contao\Widget` subclass rendering five `<select>`s
(xs–xl) and serialising to the identical `a:1:{i:0;a:5:{…}}` shape. This is the
whole reason `menatwork/contao-multicolumnwizard-bundle` can be removed.

## ADR-006 · Wrapper templates live in the consuming theme

The wrapper markup is theme-specific (`u-root`, `u-width-medium`, `row`). The
controllers reference `content_element/grid_wrapper_{start,stop}`; the theme
provides those files in its project-root `templates/` (resolvable in the back-end
preview too — Design+ ADR-10). A neutral fallback template in the bundle is a
possible later addition.

## ADR-007 · `parseTemplate` hook AND Twig function

Two independent consumers in the theme need the classes:
`parseTemplate` for legacy `.html.twig` reading flat `class`
(`block_searchable`, `mod_calendar`, the wrapper), and `simple_grid_classes()`
for the modern `designplus_*` fragment templates (the hook does not fire for
fragments). Both delegate to the same `GridClasses` service.

## ADR-008 · Package version starts at 2.0.0

This bundle is a drop-in replacement for the theme's previous, mature grid
solution (see ADR-001) — a first public release numbered 1.0.0 would suggest
an experimental first cut rather than a like-for-like swap at the same
maturity level. The first published version is **2.0.0**; nothing depends on
an earlier tag since this is the bundle's first release.

## ADR-009 · Grid view of the element list via an operations marker

A customer asked to *see* the configured column layout in the back end. The
element list now has an opt-in toggle `List | Grid` plus `xs…xl`; in grid mode
every row takes the width it renders at on that breakpoint.

- **Data path:** the existing `grid_info` operation (`ContentPaletteListener::
  gridInfoButton`) renders an invisible `<span class="tdg-marker" data-tdg=…>`
  per row with the effective values from `GridLayout`. `grid-view.js` copies
  them onto the row's `<li>` as CSS variables; `grid-view.css` lays the list out
  (flex wrap, one class per breakpoint, container query for compact cards).
  Rejected: a JSON route (extra request, flicker, own permission check) and
  copying Contao's `parent.html.twig` (the row loop is in no block, so it would
  be a full copy that breaks on core updates).
- **`grid_info` is `primary`.** Contao 5.5+/6 renders non-primary HTML
  operations only inside the ⋯ menu, and there only if they contain a link or
  button — the plain `<span>` hint was silently dropped. Marking it primary
  fixes that and puts the marker in every row.
- **One calculation:** `GridLayout` (PHP) is the source; the JS only transfers.
  The edit preview's own cascade (`grid-effective.js`) is pinned to the same
  cases by the shared fixture `tests/Fixtures/layout-cases.json` — every case,
  CSS class field included (ADR-014).
- **Wrappers simplified, on purpose:** wrapper start/stop/separator (every
  `TL_WRAPPERS` type) are always full width and their grid settings are
  ignored; elements inside take their width relative to the full list. Two
  wrappers side by side are *not* shown side by side — that would need a layout
  engine that places rows on a 12-column grid, which the flat list Contao's
  sortable needs does not allow cheaply.
- **Sources:** plugin fields win over Bootstrap-4 classes typed into the CSS
  class field (`cssID[1]`), per breakpoint and per kind (column / offset).
- **State** (`tdgGrid.mode`, `tdgGrid.bp`) lives in `localStorage`, per
  browser; default `list` / `lg`.
- **Wrapper previews are empty in the back end.** The wrapper templates open
  (start) and close (stop) `<div>`s; as list previews they swallowed the rows
  after them and broke the list and its sorting after every wrapper. Both
  controllers return an empty response in back-end scope.

## ADR-010 · `hide` hides from the breakpoint upward

The column value `hide` emits `d-{bp}-none`, which in Bootstrap hides from that
breakpoint **upward**; the plugin never emits `d-{bp}-block`. The field help
already said so, but the edit preview hid only the one breakpoint. Edit preview
(`grid-effective.js`) and grid view (`GridLayout`) now both follow Bootstrap.
Whether a theme actually ships CSS for `d-{bp}-none` is the theme's business.
On xs the class is plain `d-none` — Bootstrap 4 has no `d-xs-none` (until 2.1.0
the plugin emitted that, so "hidden" on xs never took effect). Design+ ships the
CSS and uses this bundle's classes since its ADR-40.

## ADR-011 · The grid view also reads Design+'s `u-hidden@{bp}-up/-down`

Design+ customers hide by hand with the theme utilities `u-hidden@{bp}-up` (from
bp upward) and `u-hidden@{bp}-down` (xs up to and including bp, Bootstrap 4's
`media-breakpoint-down`) — 56 uses in the theme demo, against none of the plugin
setting. A grid view that ignores them shows those elements as visible.

`GridLayout` therefore reads them from the CSS class field. They are a fixed
range, not a cascade: a breakpoint is hidden if any of them covers it, whatever
the plugin fields or `d-*` classes say (all are `display: none !important`).
This is a Design+ convention inside a generic bundle, accepted because it is
read-only: a site without these classes sees no difference. The plugin never
*emits* them — its output stays plain Bootstrap.

Badges name the hidden run a breakpoint sits in: "ausgeblendet" (all sizes),
"ab md" (to xl), "bis md" (from xs), "sm–md" (in between).

## ADR-012 · Hidden elements take no space in the grid view

The first version drew an element hidden at the active breakpoint as a hatched
mini card, 2/12 wide. It took space the frontend does not give it, so rows
wrapped differently than on the site — the one thing the grid view is there to
show.

A hidden element now has zero width (the gap before it is pulled back with a
negative margin), so the visible elements form exactly the frontend's rows. What
remains is a hatched marker in the gap before it; on hover or keyboard focus the
element opens as a popover with its range badge. Near the list's right edge the
popover and badge open to the left (`li.tdg-flip`, set in JS on hover).

No toggle to show hidden elements: the toolbar states the count ("2 Elemente bei
md ausgeblendet – sichtbar in einem anderen Breakpoint oder in der Liste").
Switching the breakpoint or the view is the way to see them — less logic, one
truth.

Hidden elements in a row share one gap. The gap is too narrow to put their
markers side by side, so each takes its slice of the marker's height (two: top
and bottom half); `hiddenRuns()` in JS sets `--tdg-run-i` / `--tdg-run-n`.

Cost: a hidden element cannot be dragged in the grid at that breakpoint (its
handle is hidden).

Supersedes the mini card in the spec `docs/superpowers/specs/2026-12-20-backend-grid-view-design.md`.

## ADR-013 · The grid view follows Bootstrap in two edge cases

**Span + offset over 12** (`col-md-8 offset-md-6`): Bootstrap puts the column on
a row of its own and lets it run past the right edge. The view cuts the card at
the row's edge (span shown as `12 − offset`, at least 1) and keeps the configured
values in an orange badge: "6 + 8/12 · über 12". A card running out of the list
looked like a bug in the plugin; the badge still says that the setting is wrong.

**Two classes for one breakpoint** in the CSS class field (`col-md-4 col-md-6`):
the class declared later in Bootstrap's stylesheet wins, not the later one in the
field. Bootstrap 4 declares `col-*` 1…12 and `offset-*` 0…11 upward and
`d-*-none` before every visible value, so the higher number wins and any visible
display value beats `none`. Until now the view took the first width and the last
offset, and could show 4/12 for an element that renders at 6/12.

## ADR-014 · The edit preview reads the CSS class field too

The preview in the edit form showed only the plugin fields, while the list's
grid view also reads `col-*` / `offset-*` / `d-*` / `u-hidden@…` typed into the
CSS class field. One element, two answers — e.g. an element hidden with
`u-hidden@md-down` looked visible in the preview.

`grid-effective.js` now ports `GridLayout::fromCssField()` and its cascade; the
preview re-renders on every keystroke in the field. That is a second copy of the
parser, accepted because the preview must react before the form is saved (no
round trip to PHP). It cannot drift silently: the shared fixture runs every case
except wrappers (they have no preview) against both, so a rule changed on one
side fails the other side's test.

## ADR-015 · Contao 5.3: tested, compact cards keep edit only

The bundle allowed `^5.3` while the grid view had only run on Contao 6. Run
against a fresh 5.3.56 install, the acceptance script passed except for compact
cards: 5.3 has no ⋯ menu, its ~10 operations are plain links that wrapped into
three lines of a 1/12 cell, and the preview is `.cte_preview`, not
`.cte_content`, so it stayed visible.

A compact card on 5.3 now keeps the edit link and the drag handle; copy, delete
and the rest are one click away in the list or at a wider breakpoint. Building a
⋯ menu of our own for a version on its way out is not worth its upkeep. The CSS
only matches 5.3's markup (`.tl_content_right > a`), Contao 6 is unaffected.

Found on the way, independent of the version: the wrappers sit in Design+'s
category `designplusPlugins` (since 1.0.0), shown as the raw key on sites
without the theme. The bundle now labels it "Grid"; Design+ overrides that with
its own label. The category itself stays, so Design+ users see no change.

## ADR-016 · Card heads shrink with their cell; only hidden elements flip

Seen on Design+'s "Home Feature Icons" (3/12 cards at lg): Contao lays out a
card's head as two content-sized grid columns (type label | operations + class
hint). The hint is `white-space: nowrap`, so `col-6 col-md-4 col-lg-3` pushed
the head past a 273px card into its neighbour, and the preview followed the
too-wide grid. A second bug: the popover flip near the right edge
(`.tdg-flip`, ADR-012) matched every `li[data-tdg-hidden]` — the attribute is
also set, empty, on visible elements — so hovering the last card of a row
moved it 8px left, onto the card before it.

In the grid view the head's columns are `fit-content(60%) minmax(0, 1fr)`:
the type label keeps its width, the operations keep their icons, the class hint
is cut with an ellipsis (the list view shows it in full), the type label too when even that does not fit. A compact card
swaps the weights (`minmax(0, 1fr) max-content`): its operations are just
edit/⋯ and the drag handle, the label gives way. The preview wraps anywhere.

The flip is set only for an element hidden at the active breakpoint, and its CSS
is written per breakpoint (`ul.tdg-bp-lg > li.tdg-flip[data-tdg-hidden~="lg"]`),
so a class left from another breakpoint cannot move a visible card.

Acceptance checks 11 (no head or preview wider than its card, every breakpoint)
and 12 (hovering a row's last card keeps it in place) cover both; the seed has
an element with a long class hint.

## ADR-017 · Toolbar in Contao's own look; switching keeps the list in place

Two points from testing 2.1.0 before its release:

- **Switching list → grid moved the first card down** (10px, 34px with hidden
  elements). In the list the first card's 18px top margin collapsed with the
  toolbar's 10px bottom margin; in the grid the list is a flex container and
  margins no longer collapse (18 + 10). On top of that, the hidden-elements
  notice existed in grid mode only and wrapped to a second toolbar line. Now
  the toolbar has no bottom margin, so the card's own 18px is the gap in both
  modes; breakpoints and notice keep their place invisibly in list mode
  (`visibility: hidden`), and the notice stays on one line, cut with an
  ellipsis (full text as its title).
- **The toolbar looked foreign** (own blue, own metrics). It now uses Contao's
  form variables (`--form-border`, `--form-bg`, `--form-bg-hover`,
  `--border-radius`), the active navigation item's grey (`--nav-bg-hover`) for
  the pressed button, and Contao's own layout icons `3rw` / `3cl` for list and
  grid, rendered by `Image::getHtml()` with their dark variant (via the small
  `BackendIcons` service, so the list listener stays unit-testable). Every
  value falls back to Contao 6's light default, so Contao 5.3 looks the same.

Considered and left out for now: moving the list/grid switch into Contao's
global operations ("Zurück · Neu · Mehrere bearbeiten"). That would look most
native, but its markup differs between 5.3 and 6 and the breakpoint switch
would need a second place anyway.

Acceptance check 13: the first card's top is the same in list and grid.

With the toolbar, the grid view's own blue (`#0594ff`) gave way to Contao's
`--blue` (wrapper edges, their tint, the hidden marker on hover) and the
over-12 badge to Contao's `--orange`; both change with Contao's dark mode.
The type label in a card head keeps up to 60% of the head
(`fit-content(60%)`), so a long class hint is cut before the label is. The
operations part is `box-sizing: border-box`: Contao pads it by 10px a side,
and as content-box it outgrew its column and covered the label by 21px. A
compact card halves both parts' side padding, which is what lets a 1/12 cell
(~42px next to an open Live Preview) show drag handle and ⋯ side by side.
Check 11 now also asserts that the operations never cover the type label.
