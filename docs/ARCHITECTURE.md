# ARCHITECTURE.md – Contao Grid Plugin

## Tree

```
contao-grid-plugin-bundle/
├── composer.json                       think-digital-agency/contao-grid-plugin
├── contao/
│   ├── config/config.php               TL_WRAPPERS + BE_FFL['gridSettingsWizard']
│   ├── dca/tl_content.php               grid fields, wrapper palettes, SQL-only legacy columns
│   ├── dca/tl_form_field.php            SQL-only legacy columns (feature not ported)
│   └── languages/{de,en}/{default,tl_content}.php
├── docs/
│   ├── ARCHITECTURE.md · DECISIONS.md
│   └── package-metadata/{de,en,logo.svg}
├── public/backend/                     served as bundles/contaogridplugin/backend/…
│   ├── grid-settings.css               edit widget styles
│   ├── grid-settings.js                edit widget: live preview + click/drag bars
│   ├── grid-effective.js               edit widget: cascade per breakpoint incl. CSS field (shared fixture)
│   ├── grid-view.css                   element list grid view: layout
│   └── grid-view.js                    element list grid view: toolbar, marker → CSS vars
└── src/
    ├── ContaoGridPluginBundle.php
    ├── ContaoManager/Plugin.php
    ├── DependencyInjection/ContaoGridPluginExtension.php
    ├── Resources/config/services.yaml  autowire scan (excludes Grid/GridConfig, Widget/)
    ├── Grid/
    │   ├── GridConfig.php               the one fixed grid (static)
    │   ├── GridClasses.php              row -> "col-* offset-*"  (service)
    │   └── GridLayout.php               row -> effective span/offset/hidden per bp (service)
    ├── Twig/GridClassesExtension.php    simple_grid_classes()
    ├── Backend/BackendIcons.php         Contao icons as HTML for the grid-view toolbar (service)
    ├── EventListener/
    │   ├── ParseTemplateListener.php    #[AsHook('parseTemplate')]
    │   ├── ContentPaletteListener.php   #[AsCallback] config.onload + config.onsubmit
    │   │                                + grid_info button_callback (class hint + layout marker)
    │   └── ListViewAssetsListener.php   #[AsCallback] config.onload: grid view assets (list views only)
    ├── Widget/GridSettingsWizard.php    BE_FFL 'gridSettingsWizard'
    └── Controller/ContentElement/
        ├── GridWrapperStartController.php   dma_simplegrid_wrapper_start
        └── GridWrapperStopController.php    dma_simplegrid_wrapper_stop
                                             (both: empty response in back-end scope)
tests/
├── Fixtures/layout-cases.json           shared PHP/JS cases for the cascade
├── Grid/ · EventListener/ · Controller/ PHPUnit (vendor/bin/phpunit)
├── js/                                  node --test tests/js/*.test.mjs
└── browser/                             Playwright acceptance against a real back end
```

The wrapper Twig templates (`content_element/grid_wrapper_{start,stop}.html.twig`)
live in the **consuming theme's** `templates/` (project-root, global namespace),
not in the bundle: their markup (`u-root` / `u-width-medium`) is theme-specific,
and the back-end element preview has no theme context (Design+ ADR-10). A generic
default template may be added to the bundle later.

## Data flow

```
tl_content row
  ├─ dma_simplegrid_columnsettings  (a:1:{i:0;a:5:{xs..xl}})
  └─ dma_simplegrid_offsetsettings
        │
        ▼
   GridClasses::forRow($row)  ──►  "col-md-6 col-lg-4 offset-md-1"
        │                                   │
        │ parseTemplate hook                │ simple_grid_classes() Twig fn
        ▼                                   ▼
   legacy templates ($template->class)   modern fragment templates (designplus_*)
```

The Design+ theme takes these classes from `simple_grid_classes()` for every
content element (its ADR-40); its older macros that parsed the fields themselves
are deprecated there. Hidden = `d-none` (xs) / `d-{bp}-none` (ADR-010); the grid
view additionally reads Design+'s `u-hidden@{bp}-up/-down` (ADR-011).

### Grid view of the element list (ADR-009)

```
tl_content row ──► GridLayout::forRow()  (plugin fields > cssID[1] classes, cascade xs→xl,
                        │                  wrappers always 12/12)
                        ▼
   grid_info operation (primary) ──► <span class="tdg-marker" hidden data-tdg='{"w":0,"bp":{"xs":[12,0,0],…}}'>
                        │            (first marker of a request also carries data-tdg-i18n)
                        ▼
   grid-view.js: marker → .tl_content → <li>: --tdg-span-{bp}, --tdg-off-{bp},
                 data-tdg-hidden, data-tdg-label-{bp}, data-tdg-wrapper;
                 toolbar before the <ul>; ul.tdg-grid.tdg-bp-{bp} from localStorage
                        ▼
   grid-view.css: flex wrap, width = (100% + gap) · span/12 − gap, badge, compact card
```

Toggle off = no `tdg-grid` class = Contao's own list. Not active in select
mode, the picker and grouped (non-`sorting`) views. Contao's sortable stays
untouched; rows remain direct children of the list.

## Value format

`GridSettingsWizard` reads/writes exactly what the previous single-row
MultiColumnWizard field did:
`serialize([ ['xs' => '', 'sm' => '6', 'md' => '', 'lg' => '3', 'xl' => ''] ])`.
So existing content needs no migration.
