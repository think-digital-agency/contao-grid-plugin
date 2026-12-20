# Design: Grid-Ansicht in der Backend-Elementliste

Stand: 2026-12-20 · Bundle: `think-digital-agency/contao-grid-plugin` (2.x) · Contao 5.3 – 6.x

> **Überholt durch ADR-012:** Ausgeblendete Elemente erscheinen nicht mehr als
> Mini-Karte, sondern ohne Breite mit einer Markierung in der Lücke und einem
> Popover; die Toolbar nennt ihre Anzahl. Die Stellen zur Mini-Karte unten gelten nicht mehr.

## Anlass und Ziel

Eine Kundenanfrage (Dezember 2026): Man möchte das eingestellte Spaltenlayout im
Backend *sehen* können, um nachzuvollziehen, was man eingestellt hat.

Heute zeigt das Plugin die **Einstellung** (Balken-Vorschau in der Bearbeitungsmaske,
grauer Klassentext in der Liste), aber nicht das **Ergebnis**: wie die Elemente eines
Artikels nebeneinander stehen. Wer `col-md-6 offset-md-1` liest, muss das Layout im Kopf
zusammensetzen. Ziel ist eine **Grid-Ansicht der Elementliste**: Die Elemente stehen dort
in den Breiten, die sie im Frontend auf dem gewählten Breakpoint haben.

Erfolg heißt: Ein Redakteur schaltet die Grid-Ansicht ein, wählt `md` und erkennt ohne
Frontend und ohne Klassen zu lesen, welche Elemente nebeneinander stehen, wo Abstände
(Offsets) sind und was ausgeblendet ist. Sortieren und Bearbeiten funktionieren weiter.

## Ziele

- Grid-Ansicht für **jede** Contao-Elementliste (`tl_content` in der Parent-Ansicht):
  Artikel, News, Events, verschachtelte Elemente (`ptable = tl_content`). Sie wirkt
  überall dort, wo Elemente Grid-Klassen haben.
- **Fallback: Ein Element ohne Grid-Klasse ist 100 % breit (12/12)**, wie `col-12` im Frontend.
- **Opt-in-Umschalter** `Liste | Grid` plus Breakpoint-Auswahl `xs · sm · md · lg · xl`.
- Breiten pro Breakpoint **effektiv**, also mit der Vererbung nach oben, wie Bootstrap sie
  rendert (`col-md-6` gilt auf `lg` und `xl`, solange dort nichts gesetzt ist).
- Offsets werden als Leerraum vor dem Element dargestellt.
- Grid-Werte kommen aus den **Plugin-Feldern und** aus von Hand eingetragenen Klassen im
  Feld „CSS-Klasse“ (`cssID[1]`).
- **Drag & Drop direkt im Raster**, ohne Rücksprung in die Listenansicht.
- Schmale Spalten werden zu **kompakten Karten**: Typ und Breiten-Badge, die Buttons liegen
  im Menü.
- Elemente, die auf dem Breakpoint ausgeblendet sind, erscheinen als **schraffierte
  Mini-Karte** („ausgeblendet ab md“).

## Nicht-Ziele

- **Keine verschachtelte Darstellung von Wrappern.** Wrapper-Start, -Stop und -Trenner
  gehen in der Grid-Ansicht **immer über die volle Breite**, ihre Grid-Einstellungen
  (Plugin oder manuell) werden dafür ignoriert. Zwei Wrapper nebeneinander zeigt die
  Ansicht bewusst **nicht** nebeneinander.
- Elemente innerhalb eines Wrappers beziehen ihre Breite auf die **volle Breite**
  (kein Faktor mit der Wrapper-Breite).
- Kein pixelgenaues Frontend-Rendering. Dafür gibt es `contao-live-preview`.
- Kein Ändern von Spaltenbreiten in der Liste (etwa durch Ziehen am Kartenrand). Breiten
  ändert man weiterhin in der Bearbeitungsmaske.
- Keine Grid-Ansicht für andere Tabellen (`tl_form_field`, `tl_module`).
- Kein Framework-Wechsel: Es bleibt beim festen Bootstrap-4-Raster (ADR-003).

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Sortieren, Kontextmenü, Mehrfachauswahl (`act=select`), Clipboard/Einfügen oder
  Turbo-Navigation von Contao funktionieren in **Listenansicht** schlechter als vorher.
  Ist der Umschalter aus, muss die Liste **identisch** zu heute sein.
- Die Ansicht widerspricht dem Frontend bei Einzelelementen außerhalb von Wrappern
  (die Wrapper-Vereinfachung ist gewollt, alles andere nicht).
- Contao-Core-Templates werden kopiert oder überschrieben.
- Ein Element wird „unsichtbar“, sodass man es nicht mehr anklicken oder bearbeiten kann.

## Rahmenbedingungen (aus Recon im Contao-Core, 5.x und 6.0 verglichen)

- Die Parent-Ansicht (`@Contao/backend/data_container/table/view/parent.html.twig`) rendert
  **eine flache `<ul>`**: ein `<li data-id>` pro Element. Wrapper sind flache Nachbarn mit
  den Klassen `wrapper_start`, `wrapper_stop`, `wrapper_separator`, `indent`, `indent_N`,
  `indent_first` und `indent_last` am inneren `div.tl_content`. Das Markup ist in 5.x und 6.0
  bis auf Details gleich.
- Sortieren läuft über den Stimulus-Controller `contao--sortable` (**SortableJS**, Handle
  `.drag-handle`) auf der `<ul>`. Die `<li>` müssen direkte Kinder der `<ul>` bleiben.
- Operationen eines Datensatzes: `DataContainerOperationsBuilder`. Gibt es in der Liste
  **irgendeine** `primary`-Operation (in Contao 6 immer, `edit` ist `primary`), werden
  nicht-primäre Operationen nur im ⋯-Menü gerendert, und dort nur dann, wenn ihr HTML ein
  `<a ` oder `<button ` enthält. **Folge: Der heutige `grid_info`-Hinweis (reines `<span>`,
  nicht primary) wird in Contao 6 vermutlich gar nicht angezeigt.** Das ist zugleich ein
  bestehender Bug und eine Voraussetzung für diesen Entwurf. Lösung: `'primary' => true`
  an der Operation `grid_info`.
- Der Breakpoint-Umschalter und die Liste müssen Turbo-Navigation und
  Teilersetzungen des DOM überleben (wie `grid-settings.js` es heute mit `turbo:*` plus
  `MutationObserver` löst).
- Keine Build-Pipeline: rohes JS (ES5-kompatibler Stil wie `grid-settings.js`) und CSS
  unter `public/backend/`.

## Gewählter Ansatz: Daten über den `grid_info`-Marker

### Erwogene Wege

| Weg | Idee | Abwägung |
|---|---|---|
| **1. Marker im `grid_info`-Callback** (gewählt) | Der vorhandene `button_callback` gibt pro Element einen unsichtbaren Marker mit den fertig berechneten Werten aus. JS überträgt sie als CSS-Variablen aufs `<li>`, Layout per CSS. | Kein Template-Eingriff, keine Zusatz-Requests, Sortieren unberührt. Risiko: Die Position des Markers hängt vom Operations-Rendering ab. Abgefangen durch `primary: true` und Zuordnung über das umschließende `<li>`. |
| 2. Eigene JSON-Route | JS sammelt `data-id`s und lädt die Grid-Werte nach. | Unabhängig vom Markup, aber ein Extra-Request pro Liste, Flackern beim Aufbau, eigene Rechteprüfung. Mehr Aufwand ohne Gewinn. |
| 3. Core-Template überschreiben | Klassen direkt ins `<li>` schreiben. | Die Schleife liegt in keinem Block, also wäre eine Vollkopie nötig. Widerspricht „extend, never copy“ und bricht bei Core-Updates. |

Entschieden vom Auftraggeber: **Weg 1.**

### Bausteine

**1. Layout-Berechnung (PHP), neu: `Grid\GridLayout`** (Service, reine Funktion, unit-testbar)

`GridLayout::forRow(array $row): array` liefert:

```php
[
  'wrapper' => bool,                 // Typ steht in TL_WRAPPERS start|stop|separator
  'bp' => [                          // effektive Werte je Breakpoint, nach Vererbung
    'xs' => ['span' => 12, 'offset' => 0, 'hidden' => false],
    'sm' => [...], 'md' => [...], 'lg' => [...], 'xl' => [...],
  ],
]
```

Regeln:
1. Wrapper (alle Typen in `$GLOBALS['TL_WRAPPERS']['start'|'stop'|'separator']`, also auch
   Accordion- oder Slider-Start/-Stop anderer Bundles): immer `span 12, offset 0, hidden false`.
   Grid-Einstellungen werden ignoriert.
2. Rohwerte je Breakpoint zusammenführen: **Plugin-Feld schlägt CSS-Feld**, je Breakpoint
   und je Art (Spalte oder Offset) getrennt. Aus dem CSS-Feld (`cssID[1]`) werden nur
   Bootstrap-4-Muster gelesen: `col-N`, `col-{bp}-N`, `offset-N`, `offset-{bp}-N`,
   `d-{bp}-none` und `d-none` (= xs ausgeblendet). Theme-eigene Klassen (`u-hidden*`,
   `order-*`) werden ignoriert. Ungültige Werte (> 12, < 0) werden verworfen.
3. Vererbung von xs nach xl: Start `span 12, offset 0, hidden false`. Ein gesetzter
   Spaltenwert ersetzt `span`. Ein Offset-Wert ersetzt `offset`, `reset` setzt 0.
   **`hide` folgt der Bootstrap-Semantik:** `d-{bp}-none` blendet ab diesem Breakpoint
   **aufwärts** aus. Das Plugin erzeugt nie ein `d-{bp}-block`, also bleibt `hidden` für alle
   größeren Breakpoints gesetzt, auch wenn dort ein Spaltenwert steht.
   *(Entscheidung des Builders: Das heutige `effective()` im Edit-Widget behandelt `hide` nur
   für den einen Breakpoint. Das widerspricht Bootstrap und wird im selben Zug angeglichen,
   damit Edit-Vorschau und Liste dasselbe zeigen.)*
4. Die Ausgabe enthält immer alle fünf Breakpoints. Der Fallback „keine Klasse = 12/12“ ergibt
   sich aus dem Startwert.

Die PHP-Berechnung ist die **einzige Quelle**. Das JS rechnet nicht selbst, es überträgt nur.
Die Duplikation mit `effective()` im JS des Edit-Widgets bleibt (anderer Zweck: Live-Werte aus
ungespeicherten Selects). Sie wird per Test-Fixture abgeglichen, siehe Tests.

**2. Marker (PHP), geändert: `ContentPaletteListener::gridInfoButton`**

- DCA: `grid_info` bekommt `'primary' => true`, damit es in Contao 5.5+ und 6 in der Zeile
  gerendert wird.
- Der Callback gibt **immer** einen Marker aus, auch ohne Grid-Klassen:
  `<span class="tdg-marker" hidden data-tdg='{"w":0,"bp":{"xs":[12,0,0],…}}'></span>`
  (kompakte Form `[span, offset, hidden]`, JSON per `StringUtil::specialchars` escaped).
- Dazu wie bisher der graue Klassentext, aber nur, wenn es Klassen gibt (unverändertes
  Verhalten in der Listenansicht, jetzt endlich sichtbar).
- Im Auswahlmodus (`act=select`) rendert Contao statt der Operationen eine Checkbox. Dort
  gibt es also keinen Marker, und die Grid-Ansicht ist in diesem Modus aus (siehe JS).

**3. Assets registrieren (PHP)**

`public/backend/grid-view.js` und `grid-view.css` werden nur in der Listenansicht von
`tl_content` eingebunden (`config.onload`, ohne `act`, oder `act=select`). Das geschieht nicht
im Edit-Widget. Pfad `bundles/contaogridplugin/backend/…|static`, analog zu `grid-settings.*`.

**4. Frontend des Backends (JS), neu: `grid-view.js`**

- **Toolbar:** Über der `<ul>` der Parent-Ansicht (nach `.tl_header`) wird eine Leiste
  eingefügt: Segment-Schalter `Liste | Grid` und, nur im Grid-Modus, Breakpoint-Schalter
  `xs sm md lg xl` mit Tooltips (`ab 768 px` …, Texte wie `GridSettingsWizard::BREAKPOINT_HINT`).
  Die Labels kommen übersetzt (de/en) über ein `data-`-Attribut am Marker-Container oder
  über `TL_LANG` → JSON-Script.
  *(Entscheidung des Builders: über ein `<script type="application/json">`, das der
  onload-Callback per `TL_MOOTOOLS`/`TL_BODY` ausgibt.)*
- **Zustand:** `localStorage` `tdgGrid.mode` (`list`|`grid`, Standard `list`) und
  `tdgGrid.bp` (Standard `lg`). Er gilt pro Browser, für alle Listen gleich.
- **Anwenden:** Für jeden Marker wird das umschließende `<li>` der Parent-`<ul>` gesucht und
  dort gesetzt: `--tdg-span-{bp}`, `--tdg-off-{bp}`, `data-tdg-hidden="md lg"` (Liste der
  Breakpoints) und `data-tdg-wrapper`. Ein `<li>` ohne Marker gilt als 12/12. Am Container
  (`.tl_listing_container.parent_view`) stehen `tdg-grid` und `tdg-bp-{bp}`. Ein Wechsel des
  Breakpoints tauscht **nur diese Klasse**, kein Neuaufbau.
- **Lebenszyklus:** Initialisierung auf `DOMContentLoaded`, `turbo:load`, `turbo:render`,
  `turbo:frame-load` und über einen `MutationObserver`, der neu eingefügte Listen-Einträge
  verarbeitet (Contao lädt Einträge nach dem Einfügen oder Kopieren per AJAX). Idempotent
  über ein Flag am `<li>`.
- **Nicht aktiv**, wenn keine Parent-`<ul>` mit Markern existiert, im Auswahlmodus, im
  Picker (`as_picker`) und in Sortiermodi, die nicht nach `sorting` sortieren (gruppierte
  Ansicht mit `tl_content_header`). Dann wird auch die Toolbar nicht angezeigt.

**5. Darstellung (CSS), neu: `grid-view.css`** (alles unter `.tdg-grid`, ohne Klasse kein Effekt)

- `ul`: `display:flex; flex-wrap:wrap; gap` (der Gap wird in die Breitenrechnung
  einbezogen: `calc((100% + gap) * span/12 - gap)`).
- `li`: Breite aus `--tdg-span-{bp}` und `margin-left` aus `--tdg-off-{bp}` des aktiven
  Breakpoints (fünf Regelblöcke `.tdg-bp-xs` … `.tdg-bp-xl`).
- Wrapper-`li`: volle Breite, flache Klammer-Leiste (Typ-Label, keine Vorschau).
  Elemente zwischen Start und Stop: Contaos `indent`-Einrückung wird im Grid-Modus
  zurückgesetzt und durch eine farbige linke Kante ersetzt (Zugehörigkeit bleibt sichtbar,
  die Breite stimmt).
- Ausgeblendet (`data-tdg-hidden` enthält den aktiven Breakpoint): schraffierte Mini-Karte,
  feste Breite 2/12 (mindestens die Kompaktbreite), Label „ausgeblendet ab {bp}“, bleibt
  anklickbar.
- **Kompakte Karte** per Container Query (`container-type: inline-size` am `li`), unter
  ca. 240 px: Vorschau (`.cte_content`) aus, Typ-Label einzeilig mit Ellipse, Breiten-Badge
  `6/12`, primäre Inline-Operationen aus, das ⋯-Menü (`.operations-menu-container`)
  sichtbar erzwingen. Es enthält alle Operationen. Rechtsklick (Contaos Kontextmenü) geht
  weiterhin. Drag-Handle bleibt sichtbar.
- Breiten-Badge auch auf normalen Karten (oben rechts, dezent).
- Dark-Mode des Backends: nur Contao-Backend-Variablen verwenden, keine festen Farben.
- `prefers-reduced-motion` respektieren (keine Übergänge beim Breakpoint-Wechsel).

**6. Sortieren im Raster**

SortableJS unterstützt Flex-Layouts mit Umbruch. Es erkennt die Richtung je nach Nachbar.
Die Contao-Konfiguration (Handle, `swapThreshold 0.65`) bleibt unangetastet. Wir ändern **nichts
am Sortable-Controller**. Nach einem Drop verschiebt sich das `<li>` mitsamt seinen
CSS-Variablen, sodass die Breite stimmt. Die Einrückung und die Wrapper-Zugehörigkeit
(Klassen vom Server) sind bis zum nächsten Neuladen veraltet. Das ist rein optisch und
akzeptiert. *(Entscheidung des Builders: falls stark irritierend, Kanten-Markierung nach
`sortable:end` per JS aus der neuen Reihenfolge neu berechnen. Optional, nicht Teil des
MVP.)*

**7. Übersetzungen**

`contao/languages/{de,en}/default.php`: Labels für Toolbar, Tooltips, „ausgeblendet ab %s“,
Badge-Title.

## Was der Auftraggeber entschieden hat

- Variante B (Grid-Ansicht), nicht nur ein Mini-Balken.
- Gilt überall, wo Elemente Grid-Klassen haben. Ohne Klasse: 100 %.
- Opt-in-Umschalter.
- Wrapper: vereinfacht. Volle Breite, Einstellungen ignoriert, Inhalte relativ zur vollen
  Breite.
- Drag & Drop direkt im Raster, ohne Rücksprung.
- Schmale Spalten: kompakte Karte.
- Manuelle Grid-Klassen im CSS-Feld werden mitgelesen.
- Standard-Breakpoint `lg`, ausgeblendete Elemente als schraffierte Mini-Karte.
- Datenweg: Marker im `grid_info`-Callback.

## Entscheidungen des Builders (zur Prüfung)

- Zustand pro Browser in `localStorage`, nicht pro Backend-User in der DB.
- Plugin-Feld schlägt CSS-Feld **je Breakpoint und Art**, nicht „ganz oder gar nicht“.
- Alle `TL_WRAPPERS`-Typen gelten als Wrapper, nicht nur die des Plugins.
- Aus dem CSS-Feld werden nur Bootstrap-4-Muster gelesen, keine Theme-Klassen wie `u-hidden*`.
- Kompakt-Schwelle ca. 240 px, Mini-Karte für Ausgeblendetes 2/12 breit.
- Grid-Ansicht aus im Auswahlmodus, im Picker und in gruppierten Sortieransichten.
- `grid_info` wird `primary` (behebt nebenbei, dass der Klassenhinweis in Contao 6 fehlt).
- `hide` nach Bootstrap-Semantik (ab Breakpoint aufwärts). Das Edit-Widget wird angeglichen.

## Tests und Abnahme

- **PHPUnit** (neu im Bundle, `require-dev`, CI-Job ergänzen): `GridLayout` mit
  Tabellen-Fällen: leer (12/12), nur xs, Vererbung, Offsets inkl. `reset`, `hide`,
  CSS-Feld allein, CSS-Feld plus Plugin (Vorrang je Breakpoint), Wrapper ignoriert
  Einstellungen, ungültige Werte. Dazu ein gemeinsames Fixture (JSON), gegen das auch
  `effective()` des Edit-Widgets per Node-Skript geprüft wird, damit beide Rechnungen
  nicht auseinanderlaufen.
- **Browser-Abnahme (Playwright)** im Design+-Dev-Docker (Bundle als Submodul
  `packages/contao-grid-plugin-bundle`), Contao 6, mit einem Demo-Artikel, der alle Fälle
  enthält:
  1. Umschalter aus: Die HTML-Struktur der Liste ist identisch zu vorher, abgesehen vom
     Marker. Screenshot vorher/nachher.
  2. Grid an, je Breakpoint xs…xl: Screenshots, Breiten der `li` gemessen gegen die
     Erwartung (Toleranz 2 px).
  3. Drag & Drop im Raster: Element verschieben, neu laden, die Reihenfolge ist gespeichert.
  4. Kompaktkarte: ⋯-Menü öffnet sich und enthält „Bearbeiten“.
  5. Turbo-Navigation zwischen zwei Artikeln: Zustand bleibt, kein doppelter Toolbar-Aufbau.
  6. Einfügen und Kopieren (Clipboard): Neue Elemente bekommen ihre Breite.
  7. Contao 5.3 (Installations-Matrix der CI): Smoke-Test, dass die Liste ohne
     JS-Fehler lädt.
- **Doku:** `README.md` (Feature-Abschnitt plus Screenshot), `docs/ARCHITECTURE.md` (neue
  Dateien, Datenfluss Marker → CSS-Variablen), `docs/DECISIONS.md` (ADR-009 „Grid-Ansicht
  über Operations-Marker, Wrapper vereinfacht“), `CHANGELOG.md` (2.1.0).

## Was dem Builder überlassen bleibt

- Genaues Markup und Styling der Toolbar im Stil des Contao-Backends.
- Ob die Übersetzungen per JSON-Script oder per `data-`-Attribut ins JS kommen.
- Feinwerte (Gap, Schwelle, Farben der Kante) nach Sichtprüfung.
- Ob das optionale Neuberechnen der Wrapper-Kanten nach dem Sortieren nötig ist.

## Offene Risiken

- **Befund außerhalb dieses Features:** Das Design+-Theme liefert kein CSS für
  `d-{bp}-none`. Im Theme-SCSS gibt es keine solche Regel. Die Plugin-Option „ausblenden“
  hat dort im Frontend also vermutlich **keine Wirkung**. Die Grid-Ansicht zeigt die
  Bootstrap-Absicht. Ob Design+ die Utility-Klassen nachrüstet, ist ein eigenes Ticket im
  Theme-Repo und vor der Umsetzung kurz im laufenden Frontend zu bestätigen.

- Contao verschiebt das Operations-Rendering erneut. Abfangen: Marker-Zuordnung über
  `closest('li')`. Fällt der Marker ganz weg, zeigt die Ansicht 12/12 an, und das JS
  blendet die Toolbar aus, wenn null Marker gefunden werden.
- Lange Vorschauen in schmalen, aber nicht kompakten Karten werden durch Contaos
  `limitHeight` (160 px) begrenzt. Das ist akzeptabel.
- Breite Bildschirme mit der Live-Preview-Sidebar (`#clp-right`) machen die Liste schmal.
  Die Prozentbreiten bleiben korrekt, es werden nur mehr Karten kompakt.
