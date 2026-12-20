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
 * Wrappers (every type in TL_WRAPPERS) are always full width.
 */
final class GridLayout
{
    private const COLUMN_PATTERN = '/^col-(?:(sm|md|lg|xl)-)?(1[0-2]|[1-9])$/';

    private const OFFSET_PATTERN = '/^offset-(?:(sm|md|lg|xl)-)?(1[01]|[0-9])$/';

    private const HIDE_PATTERN = '/^d-(?:(sm|md|lg|xl)-)?none$/';

    /**
     * @param array<string, mixed> $row
     *
     * @return array{wrapper: bool, bp: array<string, array{span: int, offset: int, hidden: bool}>}
     */
    public function forRow(array $row): array
    {
        $wrapper = $this->isWrapper((string) ($row['type'] ?? ''));

        $css = $wrapper ? [[], []] : $this->fromCssField($row['cssID'] ?? null);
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
            } elseif (\is_int($column)) {
                $span = $column;
            }

            if (isset($offsets[$bp])) {
                $offset = $offsets[$bp];
            }

            $out[$bp] = ['span' => $span, 'offset' => $offset, 'hidden' => $hidden];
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
     * @return array{array<string, int|string>, array<string, int>}
     */
    private function fromCssField(mixed $value): array
    {
        $cssId = \is_string($value) ? StringUtil::deserialize($value, true) : (\is_array($value) ? $value : []);
        $classes = $cssId[1] ?? '';

        if (!\is_string($classes) || '' === trim($classes)) {
            return [[], []];
        }

        $columns = [];
        $offsets = [];

        foreach (preg_split('/\s+/', trim($classes)) ?: [] as $token) {
            if (preg_match(self::COLUMN_PATTERN, $token, $m)) {
                $columns[($m[1] ?? '') ?: 'xs'] ??= (int) $m[2];
            } elseif (preg_match(self::OFFSET_PATTERN, $token, $m)) {
                $offsets[($m[1] ?? '') ?: 'xs'] = (int) $m[2];
            } elseif (preg_match(self::HIDE_PATTERN, $token, $m)) {
                $columns[($m[1] ?? '') ?: 'xs'] = 'hide';
            }
        }

        return [$columns, $offsets];
    }
}
