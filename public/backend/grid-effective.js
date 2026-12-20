/* Contao Grid Plugin — effective grid values per breakpoint (edit preview).
 *
 * Mirrors ThinkDigital\ContaoGridPlugin\Grid\GridLayout for the plugin fields:
 * the shared fixture tests/Fixtures/layout-cases.json keeps both in step.
 * `hide` hides from that breakpoint upward, like Bootstrap's d-{bp}-none
 * (docs/DECISIONS.md ADR-010).
 */
(function (root) {
    'use strict';

    var BP = ['xs', 'sm', 'md', 'lg', 'xl'];

    function effective(cols, offs) {
        var span = 12, off = 0, hidden = false, out = [];
        BP.forEach(function (bp) {
            var cv = cols && cols[bp];
            if (cv === 'hide') {
                hidden = true;
            } else if (cv) {
                span = parseInt(cv, 10);
            }
            var ov = offs && offs[bp];
            if (ov === 'reset') {
                off = 0;
            } else if (ov) {
                off = parseInt(ov, 10);
            }
            out.push({ bp: bp, span: span, off: off, hidden: hidden });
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
