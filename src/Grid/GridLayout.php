<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Grid;

use Contao\StringUtil;

/**
 * Effective grid values per breakpoint for one tl_content row — what the
 * element actually renders as at xs…xl, after the upward cascade.
 *
 * Single source for the back-end grid view (docs/DECISIONS.md ADR-009):
 * the list marker carries this, the JavaScript only transfers it.
 *
 * Sources, per breakpoint and per kind (column / offset): the plugin fields
 * win over Bootstrap-4 classes typed into the CSS class field (cssID[1]).
 * `hide` / `d-{bp}-none` hides from that breakpoint upward (ADR-010).
 * The Design+ utilities `u-hidden@{bp}-up` / `u-hidden@{bp}-down` hide a fixed
 * range and do not cascade; any of them hiding a breakpoint wins (ADR-011).
 * Wrappers (every type in TL_WRAPPERS) are always full width.
 */
final class GridLayout
{
    private const COLUMN_PATTERN = '/^col-(?:(sm|md|lg|xl)-)?(1[0-2]|[1-9])$/';

    private const OFFSET_PATTERN = '/^offset-(?:(sm|md|lg|xl)-)?(1[01]|[0-9])$/';

    /** d-{bp}-none hides, any other Bootstrap-4 display value shows again. */
    private const DISPLAY_PATTERN = '/^d-(?:(sm|md|lg|xl)-)?(none|inline|inline-block|block|table|table-row|table-cell|flex|inline-flex|grid)$/';

    /** Design+ utility: -up hides from bp, -down hides xs…bp (Bootstrap-4 media-breakpoint-down). */
    private const UTILITY_HIDDEN_PATTERN = '/^u-hidden@(xs|sm|md|lg|xl)-(up|down)$/';

    /**
     * @param array<string, mixed> $row
     *
     * @return array{wrapper: bool, bp: array<string, array{span: int, offset: int, hidden: bool}>}
     */
    public function forRow(array $row): array
    {
        $wrapper = $this->isWrapper((string) ($row['type'] ?? ''));

        $css = $wrapper ? [[], [], [], []] : $this->fromCssField($row['cssID'] ?? null);
        $columns = $wrapper ? [] : $this->pluginValues($row['dma_simplegrid_columnsettings'] ?? null, 'column') + $css[0];
        $offsets = $wrapper ? [] : $this->pluginValues($row['dma_simplegrid_offsetsettings'] ?? null, 'offset') + $css[1];

        // `+` keeps the plugin value where both sources set the same breakpoint.
        $span = 12;
        $offset = 0;
        $hidden = false;
        $out = [];

        foreach (GridConfig::BREAKPOINTS as $bp) {
            $column = $columns[$bp] ?? null;

            if ('hide' === $column) {
                $hidden = true;
            } else {
                if (\is_int($column)) {
                    $span = $column;
                }

                // CSS-field visibility (d-{bp}-none / d-{bp}-block …); a plugin
                // `hide` on the same breakpoint wins.
                if (isset($css[2][$bp])) {
                    $hidden = 'hide' === $css[2][$bp];
                }
            }

            if (isset($offsets[$bp])) {
                $offset = $offsets[$bp];
            }

            $out[$bp] = ['span' => $span, 'offset' => $offset, 'hidden' => $hidden || isset($css[3][$bp])];
        }

        return ['wrapper' => $wrapper, 'bp' => $out];
    }

    /**
     * Compact JSON form for the list marker: {w: 0|1, bp: {xs: [span, offset, hidden]}}.
     *
     * @param array{wrapper: bool, bp: array<string, array{span: int, offset: int, hidden: bool}>} $layout
     *
     * @return array{w: int, bp: array<string, array{int, int, int}>}
     */
    public function toMarker(array $layout): array
    {
        $bp = [];

        foreach ($layout['bp'] as $name => $values) {
            $bp[$name] = [$values['span'], $values['offset'], $values['hidden'] ? 1 : 0];
        }

        return ['w' => $layout['wrapper'] ? 1 : 0, 'bp' => $bp];
    }

    private function isWrapper(string $type): bool
    {
        if ('' === $type) {
            return false;
        }

        foreach (['start', 'stop', 'separator'] as $kind) {
            if (\in_array($type, (array) ($GLOBALS['TL_WRAPPERS'][$kind] ?? []), true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Single-row MultiColumnWizard value a:1:{i:0;a:5:{bp=>val}} → bp => int|'hide'.
     *
     * @return array<string, int|string>
     */
    private function pluginValues(mixed $value, string $kind): array
    {
        if (\is_string($value)) {
            $value = StringUtil::deserialize($value);
        }

        if (!\is_array($value) || 1 !== \count($value) || !isset($value[0]) || !\is_array($value[0])) {
            return [];
        }

        $out = [];

        foreach (GridConfig::BREAKPOINTS as $bp) {
            $raw = $value[0][$bp] ?? null;

            if (!\is_string($raw) && !\is_int($raw)) {
                continue;
            }

            $raw = (string) $raw;

            if ('column' === $kind) {
                if ('hide' === $raw) {
                    $out[$bp] = 'hide';
                } elseif (preg_match('/^(1[0-2]|[1-9])$/', $raw)) {
                    $out[$bp] = (int) $raw;
                }
            } elseif ('reset' === $raw) {
                $out[$bp] = 0;
            } elseif (preg_match('/^(1[01]|[1-9])$/', $raw)) {
                $out[$bp] = (int) $raw;
            }
        }

        return $out;
    }

    /**
     * Bootstrap-4 grid classes typed into the CSS class field.
     *
     * @return array{array<string, int>, array<string, int>, array<string, 'hide'|'show'>, array<string, true>}
     */
    private function fromCssField(mixed $value): array
    {
        $cssId = \is_string($value) ? StringUtil::deserialize($value, true) : (\is_array($value) ? $value : []);
        $classes = $cssId[1] ?? '';

        if (!\is_string($classes) || '' === trim($classes)) {
            return [[], [], [], []];
        }

        $columns = [];
        $offsets = [];
        $display = [];
        $utilityHidden = [];

        // Two classes for one breakpoint: Bootstrap 4 lets the one declared
        // later in its stylesheet win, not the later one in the class list —
        // col-/offset- run 1…12 upward, d-*-none comes before every visible
        // value. Hence max() and "show beats hide".
        foreach (preg_split('/\s+/', trim($classes)) ?: [] as $token) {
            if (preg_match(self::COLUMN_PATTERN, $token, $m)) {
                $bp = ($m[1] ?? '') ?: 'xs';
                $columns[$bp] = max($columns[$bp] ?? 0, (int) $m[2]);
            } elseif (preg_match(self::OFFSET_PATTERN, $token, $m)) {
                $bp = ($m[1] ?? '') ?: 'xs';
                $offsets[$bp] = max($offsets[$bp] ?? 0, (int) $m[2]);
            } elseif (preg_match(self::DISPLAY_PATTERN, $token, $m)) {
                $bp = ($m[1] ?? '') ?: 'xs';
                $display[$bp] = 'none' === $m[2] && 'show' !== ($display[$bp] ?? null) ? 'hide' : 'show';
            } elseif (preg_match(self::UTILITY_HIDDEN_PATTERN, $token, $m)) {
                $at = array_search($m[1], GridConfig::BREAKPOINTS, true);
                $range = 'up' === $m[2]
                    ? \array_slice(GridConfig::BREAKPOINTS, $at)
                    : \array_slice(GridConfig::BREAKPOINTS, 0, $at + 1);
                $utilityHidden += array_fill_keys($range, true);
            }
        }

        return [$columns, $offsets, $display, $utilityHidden];
    }
}
