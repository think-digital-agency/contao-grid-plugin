# Contao Grid Plugin

[![License](https://img.shields.io/packagist/l/think-digital-agency/contao-grid-plugin.svg)](LICENSE)

**[English]** A lightweight multi-breakpoint grid for Contao content elements.
Adds *column* and *offset* settings (xs–xl) to every content element and a grid
*wrapper start / stop* pair, emitting Bootstrap-style `col-*` / `offset-*`
classes. No MultiColumnWizard dependency, no framework picker — just one grid.
An opt-in grid view of the element list shows the layout at each breakpoint.
Contao 5 and 6.

```bash
composer require think-digital-agency/contao-grid-plugin
```

---

**Ein schlankes Breakpoint-Grid für Contao-Inhaltselemente.** Jedes Element
bekommt *Spalten-* und *Offset-Einstellungen* (xs–xl), dazu ein *Wrapper-Paar*
(Start/Stop) für Grid-Zeilen. Ausgabe: `col-*` / `offset-*` (Bootstrap-Stil).

## Funktionsweise

- **Spalten-/Offset-Einstellungen** — zwei Felder (`gridSettingsWizard`, je fünf
  Breakpoint-Selects) werden in jede Inhaltselement-Palette mit `cssID`
  eingehängt. Gespeichert im Feld `dma_simplegrid_columnsettings` /
  `dma_simplegrid_offsetsettings`.
- **`simple_grid_classes()`** — Twig-Funktion, liefert die Grid-Klassen der
  aktuellen Zeile (`context.data`).
- **`parseTemplate`-Hook** — hängt dieselben Klassen an `$template->class`, für
  Legacy-Templates die das flache `class` lesen.
- **Wrapper `dma_simplegrid_wrapper_start` / `_stop`** — Fragment-Controller,
  über `$GLOBALS['TL_WRAPPERS']` als Start/Stop-Paar registriert.

## Grid-Ansicht in der Elementliste

Über der Elementliste (Artikel, News, Events, verschachtelte Elemente) steht ein
Umschalter **Liste | Grid** mit der Breakpoint-Auswahl **xs · sm · md · lg · xl**.
In der Grid-Ansicht steht jedes Element in der Breite, die es auf diesem
Breakpoint im Frontend hat:

- Breite und Offset aus den Spalten-/Offset-Einstellungen, sonst aus von Hand
  eingetragenen Bootstrap-Klassen im Feld „CSS-Klasse“ (`col-md-6`,
  `offset-lg-1`, `d-md-none`, `d-md-block`). Ohne Klasse: volle Breite.
- Ein Badge zeigt die Breite (`6/12`, `2 + 4/12`). Ergeben Spalte und Offset
  mehr als 12, endet die Karte an der rechten Kante und das Badge wird orange
  („6 + 8/12 · über 12“) – im Frontend läuft das Element rechts über. Ausgeblendete Elemente
  nehmen im Raster keinen Platz ein: Eine schraffierte Markierung in der Lücke
  zeigt, wo sie stehen, beim Überfahren (oder per Tastatur-Fokus) öffnet sich
  das Element mit Badge („ausgeblendet ab md“, „bis md“, „sm–md“). Die Toolbar
  nennt die Anzahl („2 Elemente bei md ausgeblendet – …“). Sortieren lassen sie
  sich nur in einem Breakpoint, in dem sie sichtbar sind, oder in der Liste.
- Schmale Spalten werden zu kompakten Karten; die Aktionen liegen im ⋯-Menü
  (Contao 5.3 hat keins: dort bleiben „Bearbeiten“ und der Ziehgriff, alles
  andere in der Liste oder in einem breiteren Breakpoint).
- Sortieren per Drag & Drop funktioniert auch im Raster.
- Grid-Wrapper gehen bewusst immer über die volle Breite (vereinfachte
  Darstellung), die Elemente darin tragen eine farbige Kante.

Standard ist die Listenansicht; die Wahl merkt sich der Browser. Im
Auswahlmodus („Mehrere bearbeiten“) ist die Grid-Ansicht aus.

![Grid-Ansicht](docs/grid-view.png)

## Grid-Konfiguration

Ein festes Grid (`GridConfig`), Bootstrap-Stil:

| Breakpoint | Spalte      | Offset         |
|------------|-------------|----------------|
| xs         | `col-N`     | `offset-N`     |
| sm/md/lg/xl| `col-{bp}-N`| `offset-{bp}-N`|

Spaltenwert `hide` → `d-none` (xs) bzw. `d-{bp}-none`, Offsetwert `reset` →
`offset[-{bp}]-0`. Kein Framework-Auswahl-Dialog — bewusst genau ein Grid.

### Ausblenden

| Weg | Klasse | Wirkung |
|---|---|---|
| Spalten-Einstellung „ausgeblendet“ | `d-none` / `d-{bp}-none` | ab diesem Breakpoint aufwärts |
| Von Hand im CSS-Feld (Bootstrap) | `d-md-none`, `d-lg-block` … | wie Bootstrap |
| Von Hand, Theme Design+ | `u-hidden@md-up` / `u-hidden@md-down` | ab md / bis einschließlich md |

Das Theme muss CSS für die Bootstrap-Display-Klassen mitbringen (Design+ ab
seinem ADR-40). Die Grid-Ansicht im Backend und die Vorschau beim Bearbeiten
eines Elements verstehen alle drei Wege; die Vorschau folgt dem CSS-Feld schon
beim Tippen.

## Entwicklung

```bash
composer install
vendor/bin/phpunit                    # Berechnung, Marker, Controller
node --test tests/js/*.test.mjs       # Edit-Vorschau + Grid-Ansicht (Logik)
```

Browser-Abnahme gegen ein echtes Backend: [`tests/browser/README.md`](tests/browser/README.md).

## Voraussetzungen

- PHP 8.2+
- Contao 5.3 – 6.x (Grid-Ansicht getestet mit 5.3.56 und 6.0.9)

## Installation

```bash
composer require think-digital-agency/contao-grid-plugin
php bin/console cache:clear && php bin/console cache:warmup
php bin/console contao:migrate
```

Registriert sich automatisch über den Contao Manager Plugin. Feld- und
Elementtyp-Namen (`dma_simplegrid_*`) sind absichtlich stabil gehalten, damit
bereits bestehender Content ohne Update weiterläuft.

Nicht portiert (0 Nutzung im Ziel-Theme): row-/column-Elemente, Formularfeld-
Typen, push/pull/offset-right/block-grid/zusätzliche Klassen. Die zugehörigen
Spalten bleiben erhalten (SQL-only) und werden von einer späteren Migration
entfernt.

## Lizenz

LGPL-3.0-or-later — siehe [LICENSE](LICENSE).

Entwickelt von [Think Digital Agency](https://think-digital.agency).
