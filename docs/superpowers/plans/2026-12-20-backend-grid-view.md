# Backend-Grid-Ansicht Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Opt-in-Umschalter in Contaos Elementliste zeigt alle `tl_content`-Elemente in ihren effektiven Grid-Breiten pro Breakpoint an (Flex-Raster, Wrapper vereinfacht, Drag & Drop bleibt).

**Architecture:** PHP (`GridLayout`) berechnet pro Element die effektiven Werte `span/offset/hidden` je Breakpoint aus Plugin-Feldern und CSS-Feld. Der `grid_info`-Operations-Callback gibt sie als unsichtbaren JSON-Marker aus. `grid-view.js` überträgt sie als CSS-Variablen und Attribute aufs `<li>` und baut die Toolbar. `grid-view.css` macht das Layout. Contaos Sortable und Templates bleiben unangetastet.

**Tech Stack:** PHP 8.2+, Contao 5.3–6.x, PHPUnit 11, Vanilla JS (ES5-Stil, keine Build-Pipeline), CSS Container Queries, Node 22 (`node --test`), Playwright (vorinstalliert).

**Spec:** `docs/superpowers/specs/2026-12-20-backend-grid-view-design.md`

## Global Constraints

- Bundle `think-digital-agency/contao-grid-plugin`, PHP `^8.2`, `contao/core-bundle: ^5.3 || ^6.0`. Kein neuer Runtime-Dependency.
- Branch `claude/kind-planck-kuhxlq` in beiden Repos (`contao-grid-plugin`, `contao-theme-design-plus`).
- Feld- und Typnamen `dma_simplegrid_*` bleiben unverändert (ADR-002).
- Breakpoints exakt `xs sm md lg xl`, Raster 12 Spalten, Bootstrap-4-Klassen (`col-N`, `col-{bp}-N`, `offset-…`, `d-{bp}-none`).
- Kein Element ohne Klasse und kein Wrapper ist schmaler als 12/12. Wrapper = jeder Typ in `$GLOBALS['TL_WRAPPERS']['start'|'stop'|'separator']`, ihre Grid-Werte werden ignoriert.
- `hide` / `d-{bp}-none`: ausgeblendet ab diesem Breakpoint **aufwärts**.
- Plugin-Feld schlägt CSS-Feld **je Breakpoint und je Art** (Spalte / Offset).
- Ist der Umschalter aus (Standard), bleibt die Liste bis auf den unsichtbaren Marker und den jetzt sichtbaren Klassenhinweis identisch zu heute.
- `localStorage`-Schlüssel: `tdgGrid.mode` (`list`|`grid`, Standard `list`), `tdgGrid.bp` (Standard `lg`).
- CSS-Präfix `tdg-`, alles unter `.tdg-grid` gekapselt. Assets unter `bundles/contaogridplugin/backend/…|static`.
- Kein Core-Template kopieren oder überschreiben, Sortable-Controller nicht anfassen.
- Doku-Regel: Doku im selben Commit wie der Code (README, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `CHANGELOG.md`).
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_0132gXqBbAkDignnrjyabqUw`. Keine Modell-IDs in Code oder Doku.

## Review Focus

1. **Kaputte oder alte Feldwerte** (Feld ist kein Array, MultiColumnWizard mit mehreren Zeilen, `'0'`, `null`): Das Element wird zu 12/12, es gibt keine Exception und die Liste lädt weiter. Test in Task 1 (`testMalformedSettingsFallBackToFullWidth`).
2. **Unsauberes CSS-Feld** (Zeilenumbrüche, doppelte Leerzeichen, `COL-MD-6`, `col-md-13`, `col-md-0`, `col-md-`): Nur gültige, kleingeschriebene Muster zählen, alles andere wird ignoriert. Test in Task 1 (`testCssFieldIgnoresInvalidTokens`).
3. **Span plus Offset über 12** (`col-md-8 offset-md-6`): Es wird nicht gekappt, das Element bricht wie im Frontend in die nächste Zeile um. Test in Task 1 (`testSpanPlusOffsetIsNotClamped`) und Playwright-Messung in Task 5.
4. **Liste ohne Marker** (Auswahlmodus, Picker, gruppierte Ansicht, eine andere Tabelle): keine Toolbar, keine Klassen, die Liste bleibt unverändert. Test in Task 4 (Node: `shouldActivate`) und Task 5 (Playwright `act=select`).
5. **Turbo vor und zurück, AJAX-Einfügen:** keine doppelte Toolbar, neue Einträge bekommen ihre Breite. Playwright in Task 5.

---

### Task 1: `GridLayout`: effektive Werte je Breakpoint (PHP) plus Test-Infrastruktur

**Files:**
- Create: `src/Grid/GridLayout.php`
- Create: `tests/Grid/GridLayoutTest.php`
- Create: `tests/Fixtures/layout-cases.json`
- Create: `phpunit.xml.dist`
- Modify: `composer.json` (`require-dev`: `phpunit/phpunit: ^11.5`, `autoload-dev`: `ThinkDigital\ContaoGridPlugin\Tests\` → `tests/`, `scripts.test`: `phpunit`)
- Modify: `.github/workflows/ci.yml` (neuer Job `tests`: PHP 8.3 + Contao `^5.3`, PHP 8.4 + Contao `^6.0`, `composer update --no-plugins`, `vendor/bin/phpunit`, danach `node --test tests/js/`)
- Modify: `.gitignore` (`/vendor/`, `/composer.lock`, `/.phpunit.cache/`, falls nicht vorhanden)

**Interfaces:**
- Produces:
  - `final class GridLayout` (autowired service, `ThinkDigital\ContaoGridPlugin\Grid`)
  - `public function forRow(array $row): array` → `array{wrapper: bool, bp: array<'xs'|'sm'|'md'|'lg'|'xl', array{span: int, offset: int, hidden: bool}>}`
  - `public function toMarker(array $layout): array` → `array{w: 0|1, bp: array<bp, array{0: int, 1: int, 2: 0|1}>}` (kompakte Form für JSON)
  - Fixture `tests/Fixtures/layout-cases.json`: `[{ "name": string, "js": bool, "row": {type?, dma_simplegrid_columnsettings?, dma_simplegrid_offsetsettings?, cssID?}, "expect": {"xs": [span, off, hidden01], …} }]`. Plugin-Feldwerte im Fixture sind **Arrays** (`[{"xs":"","md":"6",…}]`). Der Test serialisiert sie vor dem Aufruf. `"js": true` heißt: Der Fall nutzt nur Plugin-Felder, ohne `cssID` und ohne `type`, und gilt auch für das JS-`effective()` (Task 2).

- [ ] **Step 1: Fixture schreiben.** Mindestens diese Fälle mit exakten Erwartungen:
  - `empty` → alle `[12,0,0]` (js)
  - `xs-only col 6` → alle `[6,0,0]` (js)
  - `md 6, lg 4` → xs/sm `[12,0,0]`, md `[6,0,0]`, lg/xl `[4,0,0]` (js)
  - `offset md 2, reset lg` (col md 8) → md `[8,2,0]`, lg/xl `[8,0,0]` (js)
  - `hide md` (col xs 6) → xs/sm `[6,0,0]`, md/lg/xl `[6,0,1]` (js, die Spanne bleibt erhalten, `hidden` vererbt sich nach oben)
  - `hide md then lg 4` → lg/xl `[4,0,1]` (js, ausgeblendet bleibt ausgeblendet)
  - `css only` cssID `["", "foo col-md-6 offset-lg-1"]` → md `[6,0,0]`, lg/xl `[6,1,0]`
  - `css d-none` cssID `["", "d-none"]` → alle `hidden` 1
  - `plugin beats css per bp` Plugin col md 4, CSS `col-md-6 col-lg-3` → md `[4,…]`, lg `[3,…]`
  - `wrapper ignores settings` type `dma_simplegrid_wrapper_start`, col md 6, cssID `col-lg-3` → alle `[12,0,0]`, `wrapper` true
  - `foreign wrapper` type `accordionStart` → `wrapper` true, alle `[12,0,0]`
  - `span plus offset >12` col md 8, offset md 6 → md `[8,6,0]`

- [ ] **Step 2: Failing Tests schreiben** in `tests/Grid/GridLayoutTest.php`:
  - `setUp()`: `$GLOBALS['TL_WRAPPERS'] = ['start' => ['dma_simplegrid_wrapper_start','accordionStart'], 'stop' => ['dma_simplegrid_wrapper_stop','accordionStop'], 'separator' => []];`
  - `#[DataProvider('fixtureCases')] testFixtureCase(array $row, array $expect, bool $wrapper)`: vergleicht `forRow()` nach `toMarker()` mit `expect` (`bp`) und, wo das Fixture `wrapper` angibt, mit `w`.
  - `testMalformedSettingsFallBackToFullWidth`: `columnsettings` ist `'garbage'`, `serialize([['md'=>'6'],['md'=>'3']])` (zwei Zeilen), `null`, `'0'` → alle `[12,0,0]`.
  - `testCssFieldIgnoresInvalidTokens`: cssID `["", "COL-MD-6\n col-md-13  col-md-0 col-md- offset-xl-12 col-sm-5"]` → xs `[12,0,0]`, sm..xl `[5,0,0]` (gültig sind nur Span 1–12 und Offset 0–11, kleingeschrieben).
  - `testSpanPlusOffsetIsNotClamped` (aus dem Fixture ausdrücklich zusätzlich).
  - `testWithoutWrappersGlobalNothingIsWrapper`: `unset($GLOBALS['TL_WRAPPERS'])` → kein Fehler, `wrapper` false.

- [ ] **Step 3: Tests laufen lassen, Fehlschlag prüfen**
  Run: `composer install && vendor/bin/phpunit --filter GridLayoutTest`
  Expected: FAIL `Class "ThinkDigital\ContaoGridPlugin\Grid\GridLayout" not found`

- [ ] **Step 4: `GridLayout` implementieren.** Rohwerte: Plugin-Felder über `StringUtil::deserialize`, dieselbe Ein-Zeilen-Regel wie `GridClasses::firstSetting()` (in `GridLayout` duplizieren oder in `GridClasses` `public static` machen, Entscheidung des Implementierers). Leer, `''` und `'0'` heißen „nicht gesetzt“. Spalte: `'1'`–`'12'` oder `'hide'`. Offset: `'1'`–`'11'` oder `'reset'`. CSS-Tokens per Regex, case-sensitiv:
  `^col-(?:(sm|md|lg|xl)-)?(1[0-2]|[1-9])$`, `^offset-(?:(sm|md|lg|xl)-)?(1[01]|[0-9])$` (`offset-…-0` = reset), `^d-(?:(sm|md|lg|xl)-)?none$`. Kaskade:
  ```
  span=12, off=0, hidden=false
  for bp in xs..xl:
      col = plugin.col[bp] ?? css.col[bp]       # 'hide' | int | null
      if col == 'hide': hidden = true
      elif col: span = col
      o = plugin.off[bp] ?? css.off[bp]          # 'reset'|0 → 0, int → int
      if o is not null: off = o
      out[bp] = {span, off, hidden}
  ```
  Ein Wrapper liefert sofort alle `{12,0,false}`.

- [ ] **Step 5: Tests laufen lassen**
  Run: `vendor/bin/phpunit`
  Expected: PASS (alle Fälle)

- [ ] **Step 6: CI-Job ergänzen, Commit**
  ```bash
  git add composer.json phpunit.xml.dist .gitignore .github/workflows/ci.yml src/Grid/GridLayout.php tests/
  git commit -m "feat: GridLayout computes effective per-breakpoint grid values"
  ```

---

### Task 2: Edit-Widget: `hide` nach Bootstrap-Semantik, gemeinsame Rechnung

**Files:**
- Create: `public/backend/grid-effective.js`
- Create: `tests/js/effective.test.mjs`
- Modify: `public/backend/grid-settings.js` (eigenes `effective()` entfernen, `window.TdGrid.effective` nutzen)
- Modify: `src/Widget/GridSettingsWizard.php` (zusätzlich `$GLOBALS['TL_JAVASCRIPT']['contao-grid-plugin-effective']` **vor** `grid-settings.js` registrieren, d. h. Zuweisungsreihenfolge im Konstruktor)

**Interfaces:**
- Consumes: Fixture aus Task 1 (Fälle mit `"js": true`).
- Produces: `window.TdGrid.effective(cols: {xs..xl: string}, offs: {xs..xl: string}) → Array<{bp, span, off, hidden}>`. In Node per `module.exports = { effective }` (UMD-Guard `typeof module !== 'undefined'`).

- [ ] **Step 1: Failing Test** `tests/js/effective.test.mjs` (`node:test`, `createRequire`): Für jeden `js`-Fall aus dem Fixture `cols`/`offs` aus dem ersten Array-Eintrag bauen (fehlende bp = `''`), `effective()` aufrufen, als `{bp: [span, off, hidden?1:0]}` mit `expect` vergleichen.
- [ ] **Step 2:** Run `node --test tests/js/` → Expected: FAIL (Modul fehlt)
- [ ] **Step 3:** `grid-effective.js` implementieren: dieselbe Kaskade wie in Task 1, Step 4 (hidden ist kumulativ). Die Spanne bleibt bei `hide` erhalten.
- [ ] **Step 4:** Run `node --test tests/js/` → Expected: PASS
- [ ] **Step 5:** `grid-settings.js` umstellen. `renderTracks` zeigt einen ausgeblendeten Breakpoint wie bisher (`is-hidden`, „ausgeblendet“). Manuell prüfen geht erst in Task 5, hier genügt `node --check public/backend/*.js`.
- [ ] **Step 6: Commit** `fix: hide in the edit preview applies from the breakpoint upward, like Bootstrap`

---

### Task 3: Marker im `grid_info`-Callback

**Files:**
- Modify: `contao/dca/tl_content.php` (`grid_info` bekommt `'primary' => true`)
- Modify: `src/EventListener/ContentPaletteListener.php` (`gridInfoButton`, Konstruktor erhält `GridLayout`, implementiert `Symfony\Contracts\Service\ResetInterface`)
- Modify: `contao/languages/{de,en}/default.php` (Schlüssel unter `$GLOBALS['TL_LANG']['MSC']['tdg_grid']`)
- Create: `tests/EventListener/ContentPaletteListenerTest.php`

**Interfaces:**
- Consumes: `GridLayout::forRow()`, `GridLayout::toMarker()` (Task 1), `GridClasses::forRow()` (bestehend).
- Produces (HTML-Vertrag für Task 4), **immer**, auch ohne Klassen:
  `<span class="tdg-marker" hidden data-tdg="{json toMarker}"[ data-tdg-i18n="{json}"]></span>`, gefolgt vom bisherigen grauen `<span class="tl_gray" …>` nur bei nicht-leerem `GridClasses::forRow()`. `data-tdg-i18n` steht **nur am ersten Marker pro Request** (Flag im Listener, `reset()` setzt es zurück). JSON mit `json_encode(…, JSON_THROW_ON_ERROR)` und Attribut-escaped über `StringUtil::specialchars`.
- i18n-JSON-Schlüssel (exakt): `list`, `grid`, `toolbar` (aria-label), `hiddenFrom` (`"ausgeblendet ab %s"` / `"hidden from %s"`), `bp` (Objekt `xs..xl` → Tooltip: `"alle Größen"`, `"ab 576 px"`, `"ab 768 px"`, `"ab 992 px"`, `"ab 1200 px"`; en: `"all sizes"`, `"from 576 px"` …).

- [ ] **Step 1: Failing Tests:**
  - `testMarkerIsAlwaysRendered`: Zeile ohne Grid-Felder → enthält `class="tdg-marker"` und `data-tdg="{&quot;w&quot;:0,&quot;bp&quot;:{&quot;xs&quot;:[12,0,0]` und **kein** `tl_gray`.
  - `testMarkerAndHintForGridElement`: col md 6 → Marker mit `"md":[6,0,0]` plus `tl_gray` mit `col-md-6`.
  - `testI18nOnlyOnFirstMarkerUntilReset`: 1. Aufruf enthält `data-tdg-i18n`, 2. nicht, nach `reset()` wieder ja.
  - `testDcaOperationIsPrimary`: `include` der DCA-Datei mit vorbereitetem `$GLOBALS['TL_DCA']` → `['list']['operations']['grid_info']['primary'] === true`.
  - TL_LANG und TL_WRAPPERS im `setUp()` setzen.
- [ ] **Step 2:** Run `vendor/bin/phpunit --filter ContentPaletteListenerTest` → Expected: FAIL
- [ ] **Step 3:** Implementieren. `gridInfoButton(array $row): string` bleibt die Callback-Signatur.
- [ ] **Step 4:** Run `vendor/bin/phpunit` → Expected: PASS (inkl. Task 1)
- [ ] **Step 5: Commit** `feat: grid_info renders a layout marker and is a primary operation`

---

### Task 4: Grid-Ansicht: Assets, Toolbar, Layout (JS + CSS)

**Files:**
- Create: `src/EventListener/ListViewAssetsListener.php` (`#[AsCallback(table: 'tl_content', target: 'config.onload')]`, `registerAssets(): void`: nur wenn `Input::get('act')` leer oder `'select'` ist, Request-Scope Backend)
- Create: `public/backend/grid-view.js`
- Create: `public/backend/grid-view.css`
- Create: `tests/js/grid-view.test.mjs`
- Create: `tests/EventListener/ListViewAssetsListenerTest.php`

**Interfaces:**
- Consumes: Marker-Vertrag aus Task 3.
- Produces: `TL_CSS['contao-grid-plugin-view']`, `TL_JAVASCRIPT['contao-grid-plugin-view']`. Node-Exports von `grid-view.js` (UMD-Guard wie Task 2):
  - `parseMarker(json: string) → {wrapper: bool, bp: {xs..xl: {span, off, hidden}}} | null` (null bei ungültigem JSON)
  - `liAttributes(parsed, i18n) → {style: {'--tdg-span-xs': '12', '--tdg-off-xs': '0', … für alle 5 bp}, attrs: {'data-tdg-wrapper': '1'|undefined, 'data-tdg-hidden': 'md lg xl'|'' , 'data-tdg-label-xs': '12/12' | 'ausgeblendet ab md', …}}`
  - `shouldActivate(markerCount: number, isSelectMode: bool, hasGroupHeaders: bool) → bool`
  - `readState(storage) → {mode, bp}` mit Fallback auf `list`/`lg` bei ungültigen Werten

**DOM-Regeln (exakt):**
- Eintrag: `marker.closest('.tl_content').parentElement` (das `<li>`), Liste: dessen `parentElement` (die `<ul>`). **Nicht** `marker.closest('ul')`, das trifft die Operations-`<ul>`.
- Auswahlmodus: Die Liste enthält `.tl_tree_checkbox`. Gruppierte Ansicht: Die Liste enthält `.tl_content_header`. Picker: `.tl_listing_container` hat `[data-picker-value]` bzw. Input in `.tl_content_right` (Implementierer prüft das am DOM). In all diesen Fällen bleibt alles unverändert.
- Toolbar `<div class="tdg-toolbar" role="toolbar" aria-label="…">` direkt **vor** der `<ul>`. Zwei Gruppen aus `<button type="button" aria-pressed>`: `Liste | Grid` und `xs sm md lg xl` (Gruppe 2 nur im Grid-Modus sichtbar, `title` = Tooltip). Idempotent: existiert `ul.previousElementSibling.classList.contains('tdg-toolbar')`, wird keine zweite gebaut.
- Grid an: `ul.classList.add('tdg-grid', 'tdg-bp-' + bp)`. Breakpoint-Wechsel tauscht nur `tdg-bp-*`. Zustand in `localStorage`, Änderung wirkt auf alle Listen der Seite.
- Ein `<li>` ohne Marker bekommt keine Variablen. Die CSS-Defaults (12/12) greifen.
- Lebenszyklus wie `grid-settings.js`: `DOMContentLoaded`, `turbo:load`, `turbo:render`, `turbo:frame-load`, `MutationObserver` (gedrosselt auf 30 ms, reagiert auf neue `.tdg-marker`). Pro `<li>` Flag `data-tdg-done`.

**CSS-Regeln (exakt, Feinwerte frei):**
- `ul.tdg-grid { display:flex; flex-wrap:wrap; gap: var(--tdg-gap, 8px); }`
- `ul.tdg-grid > li { --tdg-span:12; --tdg-off:0; flex: 0 0 calc((100% + var(--tdg-gap,8px)) * var(--tdg-span) / 12 - var(--tdg-gap,8px)); margin-left: calc((100% + var(--tdg-gap,8px)) * var(--tdg-off) / 12); min-width:0; container-type:inline-size; position:relative; }`
- Je bp: `ul.tdg-bp-md > li { --tdg-span: var(--tdg-span-md, 12); --tdg-off: var(--tdg-off-md, 0); }`
- Badge: `ul.tdg-bp-md > li::after { content: attr(data-tdg-label-md); }` (oben rechts, dezent)
- Wrapper `li[data-tdg-wrapper]`: volle Breite, `.cte_content` ausgeblendet, kompakte Leiste.
- Einrückung: Contaos `.indent`-Einzug im Grid-Modus auf 0 setzen. Die verursachende Core-Regel am DOM per DevTools ermitteln und gezielt neutralisieren. Ersatz: `border-left: 3px solid` in einer Backend-Akzentfarbe.
- Ausgeblendet `ul.tdg-bp-md > li[data-tdg-hidden~="md"]`: `--tdg-span:2; --tdg-off:0`, schraffiert (`repeating-linear-gradient`), Vorschau aus, Label aus `data-tdg-label-md`.
- Kompakt `@container (max-width: 240px)`: `.cte_content` aus, Typ-Label einzeilig mit `text-overflow:ellipsis`, alle `.operations > ul > li` außer `.operations-menu-container` aus, `.operations-menu-container.is-hidden` sichtbar machen. `.drag-handle` bleibt.
- Farben nur über Contao-Backend-Variablen bzw. `currentColor`, Dark Mode prüfen. `@media (prefers-reduced-motion: reduce)` ohne Transitions.

- [ ] **Step 1: Failing Node-Tests** `tests/js/grid-view.test.mjs`:
  - `parseMarker` mit gültigem Marker aus Task 3, mit `'{'` → `null`.
  - `liAttributes`: col md 6 → `style['--tdg-span-md'] === '6'`, `attrs['data-tdg-label-md'] === '6/12'`, Offset 2 → `'2 + 6/12'`. Ausgeblendet ab md → `attrs['data-tdg-hidden'] === 'md lg xl'`, `attrs['data-tdg-label-lg'] === 'ausgeblendet ab md'`. Wrapper → `attrs['data-tdg-wrapper'] === '1'`.
  - `shouldActivate(0,false,false) === false`, `(3,true,false) === false`, `(3,false,true) === false`, `(3,false,false) === true`.
  - `readState({getItem: () => 'nonsense'})` → `{mode:'list', bp:'lg'}`.
- [ ] **Step 2:** Run `node --test tests/js/` → Expected: FAIL
- [ ] **Step 3:** `grid-view.js` implementieren (pure Funktionen plus DOM-Teil), `grid-view.css` schreiben.
- [ ] **Step 4: PHP-Test** `ListViewAssetsListenerTest`: registriert bei `act` leer, nicht bei `act=edit`. Request über `Input`/`RequestStack` setzen, Ansatz frei.
- [ ] **Step 5:** Run `node --test tests/js/ && vendor/bin/phpunit && node --check public/backend/grid-view.js` → Expected: PASS
- [ ] **Step 6: Commit** `feat: opt-in grid view for the content element list`

---

### Task 5: Browser-Abnahme im Design+-Docker (Contao 6)

**Files:**
- Create: `tests/browser/grid-view.mjs` (Playwright-Skript, kein Test-Runner nötig, gibt `✓`/`✗` je Check aus, Exit-Code ≠ 0 bei Fehler)
- Create: `tests/browser/seed.sql` (Demo-Artikel mit allen Fällen, idempotent per fester `id`-Range, z. B. 990001–990030)
- Create: `tests/browser/README.md` (Ablauf in 10 Zeilen)

**Setup (einmalig, nicht committen außer den Dateien oben):**
1. `cd /home/user/contao-theme-design-plus && git submodule update --init packages/contao-grid-plugin-bundle` und das Submodul auf den Branch `claude/kind-planck-kuhxlq` des Plugins bringen (`git -C packages/contao-grid-plugin-bundle fetch origin claude/kind-planck-kuhxlq && git -C … checkout FETCH_HEAD`).
2. `docker compose up -d`, `docker compose exec php composer install`, `docker compose exec php bin/console contao:migrate --no-interaction`, `assets:install public --symlink` bzw. `contao:symlinks`, dann `cache:clear --no-warmup` + `cache:warmup` (CLAUDE.md).
3. Test-Admin: `docker compose exec php bin/console contao:user:create --username=tdg-test --name=Test --email=test@example.invalid --password=… --admin`.
4. `seed.sql` einspielen: ein Artikel mit `text` ohne Klasse; `text` col md 6 und `image` col md 6; `text` col lg 4 offset lg 2; `text` mit CSS-Feld `col-md-3`; Wrapper start, zwei `text` col md 6, Wrapper stop; `text` hide md; `text` col md 8 offset md 6; zwölf `text` col lg 1 (Kompaktkarten).

**Checks im Skript** (Viewport 1440×900, Backend-URL des Artikels `contao?do=article&table=tl_content&id=<seed-article>`):
- [ ] **1 Aus = unverändert:** Mit `localStorage` leer ist keine `.tdg-grid` gesetzt und die Toolbar existiert. Screenshot `off.png`. Der Klassenhinweis `col-md-6` ist sichtbar (Bug-Fix aus Task 3).
- [ ] **2 Breiten:** Grid an, je `xs…xl` die `li`-Breiten messen. Erwartung `(W + 8) * span/12 - 8` ± 2 px, W = Breite der `ul`. Prüfen: Wrapper = W, Elemente ohne Klasse = W, `col-md-8 offset-md-6` beginnt auf `md` in einer neuen Zeile. Screenshot je Breakpoint.
- [ ] **3 Ausgeblendet:** Auf `md` ist das hide-Element schraffiert und hat das Label „ausgeblendet ab md“, auf `sm` erscheint es normal.
- [ ] **4 Drag & Drop:** Im Grid auf `lg` das zweite Element per `.drag-handle` hinter das vierte ziehen, Seite neu laden. Die Reihenfolge ist gespeichert (Reihenfolge der `data-id` vergleichen).
- [ ] **5 Kompaktkarte:** Ein `col-lg-1`-Element zeigt keine `.cte_content`, ein Klick auf ⋯ öffnet das Menü mit „Bearbeiten“.
- [ ] **6 Turbo:** Zu einem anderen Artikel navigieren und zurück. Es gibt genau eine `.tdg-toolbar`, der Zustand ist weiterhin `grid`/`lg`.
- [ ] **7 Einfügen:** Ein Element kopieren und einfügen. Das neue `li` hat `data-tdg-done`.
- [ ] **8 Auswahlmodus:** `act=select` hat keine Toolbar und kein `.tdg-grid`.
- [ ] **9 Konsole:** keine JS-Fehler über alle Checks (`page.on('pageerror')`).
- [ ] **10 Edit-Widget:** Das hide-md-Element bearbeiten. Die Balken md, lg und xl sind ausgeblendet (Task 2).
- [ ] **Step: Run** `node tests/browser/grid-view.mjs --base http://localhost:8080` → Expected: alle `✓`, Exit-Code 0. Fehler zuerst in Task 3 oder 4 beheben, dann erneut laufen lassen.
- [ ] **Step: Contao 5.3 Smoke** *(wenn eine 5.3-Umgebung verfügbar ist, sonst im Ergebnisbericht als nicht ausgeführt melden)*: Die Liste lädt ohne JS-Fehler, und der Grid-Umschalter funktioniert.
- [ ] **Step: Falls Docker hier nicht läuft:** Den Check als „nicht ausgeführt“ melden und den Ablauf im Bericht nennen. Nicht als bestanden melden.
- [ ] **Commit** `test: browser acceptance script for the grid view`

---

### Task 6: Doku, Version, Theme-Ticket

**Files:**
- Modify: `README.md` (Abschnitt „Grid-Ansicht in der Elementliste“ (de) plus Kurzsatz im englischen Intro. Screenshot aus Task 5 als `docs/grid-view.png`)
- Modify: `docs/ARCHITECTURE.md` (Tree: `GridLayout.php`, `ListViewAssetsListener.php`, `grid-effective.js`, `grid-view.{js,css}`, `tests/`. Datenfluss: `GridLayout → grid_info marker → grid-view.js → CSS vars`)
- Modify: `docs/DECISIONS.md` (ADR-009 „Grid-Ansicht über Operations-Marker, Wrapper vereinfacht“: Alternativen JSON-Route und Template-Kopie, Gründe, `primary: true`. ADR-010 „`hide` gilt ab Breakpoint aufwärts“)
- Modify: `CHANGELOG.md` (`## [2.1.0] - <Datum>`: Added Grid-Ansicht. Fixed Klassenhinweis in Contao 5.5+/6 unsichtbar. Fixed `hide`-Vorschau im Edit-Widget)
- Modify (Theme-Repo `contao-theme-design-plus`, Branch `claude/kind-planck-kuhxlq`): `BACKLOG.md`, neuer Punkt: „Design+ hat kein CSS für `d-{bp}-none`. Die Grid-Plugin-Option ‚ausblenden‘ wirkt im Frontend nicht. Utility-Klassen nachrüsten (Bootstrap-Semantik: ab Breakpoint aufwärts).“ Vorher im laufenden Docker-Frontend bestätigen (Element mit hide md, Breite > 768 px, ist sichtbar?). Das Ergebnis kommt in den Punkt.

- [ ] **Step 1:** Doku schreiben. Jede genannte Datei bzw. Klasse muss existieren: `grep` gegen den Tree.
- [ ] **Step 2:** Run `composer validate --strict --no-check-publish && vendor/bin/phpunit && node --test tests/js/` → Expected: PASS
- [ ] **Step 3: Commit** (Plugin) `docs: grid view, ADR-009/010, changelog 2.1.0`. Theme-Repo getrennt: `docs(backlog): d-*-none utilities missing for grid plugin hide`
- [ ] **Step 4: Push** beider Branches: `git push -u origin claude/kind-planck-kuhxlq` (bei Netzfehler bis zu 4× mit Backoff). **Kein PR, kein Tag, kein Release** ohne ausdrückliche Freigabe.
