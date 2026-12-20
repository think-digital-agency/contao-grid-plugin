<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Grid;

/**
 * The single, hard-coded grid definition (CONTAO6_MIGRATION.md ADR-14).
 *
 * Mirrors the `bootstrap4` grid preset the theme actually runs, reduced to the
 * two features in use: columns + offset.
 *
 *   xs             -> col-%d      / offset-%d
 *   sm|md|lg|xl     -> col-{bp}-%d / offset-{bp}-%d
 *   column value "hide"   -> d-none (xs) / d-{bp}-none (Bootstrap 4 has no d-xs-none)
 *   offset value  "reset" -> offset[-{bp}]-0   (hasColumnOffsetReset)
 */
final class GridConfig
{
    /** Breakpoints in output order. */
    public const BREAKPOINTS = ['xs', 'sm', 'md', 'lg', 'xl'];

    /** Selectable column / offset sizes. */
    public const SIZES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

    public const HAS_OFFSET_RESET = true;

    /**
     * Bootstrap 4 display utilities (d-none, d-md-block, d-print-flex …). They
     * belong on the grid column like col-*: on the inner element they hide only
     * the content and leave an empty column. Exact names only, so look-alikes
     * such as d-custom stay on the element.
     */
    public const DISPLAY_CLASS_PATTERN = '/^d-(?:(?:sm|md|lg|xl|print)-)?(?:none|inline|inline-block|block|table|table-row|table-cell|flex|inline-flex)$/';

    public static function columnClass(string $breakpoint, string $value): string
    {
        return 'xs' === $breakpoint ? 'col-'.$value : 'col-'.$breakpoint.'-'.$value;
    }

    public static function offsetClass(string $breakpoint, string $value): string
    {
        return 'xs' === $breakpoint ? 'offset-'.$value : 'offset-'.$breakpoint.'-'.$value;
    }

    public static function hideClass(string $breakpoint): string
    {
        return 'xs' === $breakpoint ? 'd-none' : 'd-'.$breakpoint.'-none';
    }
}
