# Changelog

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.1.0] - unreleased

### Added
- Grid view of the back-end element list: an opt-in toggle `List | Grid` with
  a breakpoint switch `xs…xl` shows every element in the width it renders at
  (offsets as space, hidden elements as a zero-width marker in the gap with a
  hover popover and a count in the toolbar, narrow cells as compact cards).
  Reads the plugin's column/offset settings and Bootstrap grid classes typed
  into the CSS class field. Drag & drop works in the grid.
  Wrappers are shown full width (simplified on purpose, see ADR-009).
  Also reads the Design+ utilities `u-hidden@{bp}-up/-down` and Bootstrap
  `d-*` display classes; badges name the hidden range (ADR-011).
  Span + offset over 12 is cut at the row's edge with an orange badge; two
  classes for one breakpoint resolve as in Bootstrap's stylesheet (ADR-013).
  A card's head shrinks with its cell: a long class hint is cut with an
  ellipsis instead of running into the next card (ADR-016).
  The toolbar uses Contao's own form styles and layout icons (light and dark),
  and switching between list and grid keeps the list in place (ADR-017).
- The edit preview reads the CSS class field as well (Bootstrap grid and
  display classes, `u-hidden@…`) and follows it while typing (ADR-014).
- Grid view tested on Contao 5.3: compact cards there keep edit and the drag
  handle (5.3 has no ⋯ menu) and hide the preview (ADR-015).

### Fixed
- Without the Design+ theme the wrappers' element category showed as the raw
  key `designplusPlugins`; it is labelled "Grid" now (ADR-015).
- The grey grid-class hint in the element list was not shown in Contao 5.5+ / 6
  (the operation was not marked `primary`).
- Grid wrappers broke the element list (and its sorting) in the back end: the
  wrapper start/stop previews rendered unbalanced `<div>`s.
- The edit preview treated `hide` as "only this breakpoint"; it now hides from
  the breakpoint upward, like Bootstrap's `d-{bp}-none` and the field help.
- "Hidden" on xs emitted `d-xs-none`, which Bootstrap does not have — it now
  emits `d-none`, so an element hidden on xs is hidden on every size, as
  configured. **Visible change** for such elements.
- The grid wrapper put Bootstrap display classes (`d-none`, `d-md-block` …, from
  the CSS field and the plugin's own "hidden") on its inner element, so a hidden
  wrapper left an empty column; they now go on the grid column, like `col-*`.
  Only exact Bootstrap names move (`d-custom` stays inside). A wrapper with only
  visibility classes and no column class stays full width (`col-12`).

## [2.0.1] - 2026-09-05

### Changed
- Removed remaining references to the previous grid extension this bundle
  replaces from code comments and docs (kept: the `dma_simplegrid_*` field
  and element-type names, which are real DB/DCA identifiers needed for
  backward compatibility, not a package reference).
- Removed `docs/PUBLISHING.md` — publishing is complete, and the two sibling
  bundles never carried this file either.

## [2.0.0] - 2026-09-05

Initial release — built for the Contao Design+ theme (Contao 6 migration,
WP-2) as a lightweight multi-breakpoint grid for content elements. Removes
the transitive `menatwork/contao-multicolumnwizard-bundle` dependency.
Package version starts at 2.0.0 rather than 1.0.0 — see `docs/DECISIONS.md`
ADR-008.

### Added
- `GridConfig` / `GridClasses` — one fixed grid definition (`bootstrap4`-style
  preset, columns + offset), `col-*` / `offset-*` output, `hide` → `d-{bp}-none`,
  `reset` → `offset[-{bp}]-0`
- `simple_grid_classes()` Twig function (`GridClassesExtension`)
- `ParseTemplateListener` — `parseTemplate` hook, appends grid classes to
  `$template->class` for legacy templates
- `GridWrapperStartController` / `GridWrapperStopController` — fragment
  controllers for `dma_simplegrid_wrapper_start` / `_stop`, registered as a
  `TL_WRAPPERS` start/stop pair
- `GridSettingsWizard` — `gridSettingsWizard` back-end widget, a five-select
  MultiColumnWizard replacement; value stored in the same `a:1:{i:0;a:5:{…}}`
  format as before
- `ContentPaletteListener` — injects the column/offset fields into every content
  element palette with `cssID`, auto-creates the wrapper stop element
- Dual compatibility: `contao/core-bundle: ^5.3 || ^6.0`

### Not ported from the previous grid solution
- Row / column start-stop content elements (0 rows in use)
- Form field types + `loadFormField` hook (0 rows in use)
- push / pull / offset-right / block grid / additional-classes features
- The `tl_settings` grid-framework picker (~12 presets) — one fixed grid instead

The DB columns for the unported features are kept SQL-only for rollback safety
and dropped by a later migration.
