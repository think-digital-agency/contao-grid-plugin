/* Contao Grid Plugin — effective grid values per breakpoint (edit preview).
 *
 * Mirrors ThinkDigital\ContaoGridPlugin\Grid\GridLayout: the plugin fields,
 * Bootstrap-4 classes typed into the CSS class field (they lose to a plugin
 * value on the same breakpoint) and Design+'s u-hidden@{bp}-up/-down. The
 * shared fixture tests/Fixtures/layout-cases.json keeps both in step.
 * `hide` / d-{bp}-none hides from that breakpoint upward (docs/DECISIONS.md
 * ADR-010), u-hidden is a fixed range that always wins (ADR-011), two classes
 * for one breakpoint resolve as in Bootstrap's stylesheet (ADR-013).
 */
(function (root) {
    'use strict';

    var BP = ['xs', 'sm', 'md', 'lg', 'xl'];

    var COLUMN = /^col-(?:(sm|md|lg|xl)-)?(1[0-2]|[1-9])$/;
    var OFFSET = /^offset-(?:(sm|md|lg|xl)-)?(1[01]|[0-9])$/;
    var DISPLAY = /^d-(?:(sm|md|lg|xl)-)?(none|inline|inline-block|block|table|table-row|table-cell|flex|inline-flex|grid)$/;
    var UTILITY_HIDDEN = /^u-hidden@(xs|sm|md|lg|xl)-(up|down)$/;

    // GridLayout::fromCssField(): {columns, offsets, display, utilityHidden}.
    function fromCssField(classes) {
        var out = { columns: {}, offsets: {}, display: {}, utilityHidden: {} };
        String(classes || '').trim().split(/\s+/).forEach(function (token) {
            var m, bp;
            if ((m = COLUMN.exec(token))) {
                bp = m[1] || 'xs';
                out.columns[bp] = Math.max(out.columns[bp] || 0, +m[2]);
            } else if ((m = OFFSET.exec(token))) {
                bp = m[1] || 'xs';
                out.offsets[bp] = Math.max(out.offsets[bp] || 0, +m[2]);
            } else if ((m = DISPLAY.exec(token))) {
                bp = m[1] || 'xs';
                out.display[bp] = m[2] === 'none' && out.display[bp] !== 'show' ? 'hide' : 'show';
            } else if ((m = UTILITY_HIDDEN.exec(token))) {
                var at = BP.indexOf(m[1]);
                (m[2] === 'up' ? BP.slice(at) : BP.slice(0, at + 1)).forEach(function (b) {
                    out.utilityHidden[b] = true;
                });
            }
        });
        return out;
    }

    // cols / offs: the plugin's select values per breakpoint ('' = unset,
    // 'hide', 'reset', '1'…'12'); cssClasses: the CSS class field (optional).
    function effective(cols, offs, cssClasses) {
        var css = fromCssField(cssClasses);
        var span = 12, off = 0, hidden = false, out = [];
        BP.forEach(function (bp) {
            var cv = cols && cols[bp];
            if (cv === 'hide') {
                hidden = true;
            } else {
                if (cv) {
                    span = parseInt(cv, 10);
                } else if (css.columns[bp]) {
                    span = css.columns[bp];
                }
                // CSS-field visibility; a plugin `hide` on the same breakpoint wins.
                if (css.display[bp]) {
                    hidden = css.display[bp] === 'hide';
                }
            }
            var ov = offs && offs[bp];
            if (ov === 'reset') {
                off = 0;
            } else if (ov) {
                off = parseInt(ov, 10);
            } else if (css.offsets[bp] !== undefined) {
                off = css.offsets[bp];
            }
            out.push({ bp: bp, span: span, off: off, hidden: hidden || !!css.utilityHidden[bp] });
        });
        return out;
    }

    // Same class GridConfig::hideClass() emits: Bootstrap 4 has no d-xs-none.
    function hideClass(bp) {
        return bp === 'xs' ? 'd-none' : 'd-' + bp + '-none';
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { effective: effective, hideClass: hideClass };
    } else {
        root.TdGrid = root.TdGrid || {};
        root.TdGrid.effective = effective;
        root.TdGrid.hideClass = hideClass;
    }
})(typeof window !== 'undefined' ? window : this);
