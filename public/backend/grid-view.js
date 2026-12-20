/* Contao Grid Plugin — grid view of the back-end element list (opt-in).
 *
 * Every list row carries an invisible marker from the `grid_info` operation
 * (ContentPaletteListener::gridInfoButton) with the effective span / offset /
 * hidden values per breakpoint, computed in PHP (GridLayout). This script only
 * transfers them to the row's <li> as CSS variables and data attributes and
 * adds the toolbar; grid-view.css does the layout. Contao's markup and its
 * sortable controller stay untouched (docs/DECISIONS.md ADR-009).
 */
(function (root) {
    'use strict';

    var BP = ['xs', 'sm', 'md', 'lg', 'xl'];
    var MODES = ['list', 'grid'];
    var KEY_MODE = 'tdgGrid.mode';
    var KEY_BP = 'tdgGrid.bp';
    var DEFAULTS = { mode: 'list', bp: 'lg' };
    var FALLBACK_I18N = {
        list: 'List',
        grid: 'Grid',
        toolbar: 'Element list view',
        hidden: 'hidden',
        hiddenFrom: 'hidden from %s',
        hiddenUntil: 'hidden up to %s',
        hiddenRange: 'hidden %s–%s',
        hiddenOne: '1 element hidden at %s – visible at another breakpoint or in the list',
        hiddenMany: '%d elements hidden at %s – visible at another breakpoint or in the list',
        overflow: 'over 12',
        bp: { xs: 'all sizes', sm: 'from 576 px', md: 'from 768 px', lg: 'from 992 px', xl: 'from 1200 px' }
    };

    // --- pure helpers (unit-tested in tests/js/grid-view.test.mjs) ----------

    function parseMarker(json) {
        var data;
        try {
            data = JSON.parse(json);
        } catch (e) {
            return null;
        }
        if (!data || typeof data !== 'object' || !data.bp) {
            return null;
        }
        var out = { wrapper: data.w === 1, bp: {} };
        for (var i = 0; i < BP.length; i++) {
            var v = data.bp[BP[i]];
            if (!v || v.length !== 3) {
                return null;
            }
            out.bp[BP[i]] = { span: +v[0], off: +v[1], hidden: v[2] === 1 };
        }
        return out;
    }

    // Label for a hidden breakpoint: the contiguous hidden run it sits in.
    function hiddenLabel(parsed, i, t) {
        var start = i, end = i;
        while (start > 0 && parsed.bp[BP[start - 1]].hidden) { start--; }
        while (end < BP.length - 1 && parsed.bp[BP[end + 1]].hidden) { end++; }
        var last = end === BP.length - 1;
        if (start === 0 && last) {
            return t('hidden');
        }
        if (last) {
            return t('hiddenFrom').replace('%s', BP[start]);
        }
        if (start === 0) {
            return t('hiddenUntil').replace('%s', BP[end]);
        }
        return t('hiddenRange').replace('%s', BP[start]).replace('%s', BP[end]);
    }

    function liAttributes(parsed, i18n) {
        var style = {}, attrs = {}, hidden = [], over = [];
        var t = function (key) { return (i18n && i18n[key]) || FALLBACK_I18N[key]; };

        BP.forEach(function (bp, i) {
            var v = parsed.bp[bp];
            // Span + offset over 12 overflows the row in Bootstrap too; the view
            // cuts the card at the row's edge and says so in the badge (ADR-013).
            var overflows = !v.hidden && v.span + v.off > 12;
            style['--tdg-span-' + bp] = String(overflows ? Math.max(1, 12 - v.off) : v.span);
            style['--tdg-off-' + bp] = String(v.off);
            if (v.hidden) {
                hidden.push(bp);
            }
            if (overflows) {
                over.push(bp);
            }
            attrs['data-tdg-label-' + bp] = v.hidden
                ? hiddenLabel(parsed, i, t)
                : (v.off ? v.off + ' + ' : '') + v.span + '/12' + (overflows ? ' · ' + t('overflow') : '');
        });

        attrs['data-tdg-hidden'] = hidden.join(' ');
        if (over.length) {
            attrs['data-tdg-over'] = over.join(' ');
        }
        if (parsed.wrapper) {
            attrs['data-tdg-wrapper'] = '1';
        }

        return { style: style, attrs: attrs };
    }

    function shouldActivate(markerCount, isSelectMode, hasGroupHeaders) {
        return markerCount > 0 && !isSelectMode && !hasGroupHeaders;
    }

    function readState(storage) {
        var mode = null, bp = null;
        try {
            mode = storage && storage.getItem(KEY_MODE);
            bp = storage && storage.getItem(KEY_BP);
        } catch (e) {
            // storage disabled (privacy mode): defaults
        }
        return {
            mode: MODES.indexOf(mode) !== -1 ? mode : DEFAULTS.mode,
            bp: BP.indexOf(bp) !== -1 ? bp : DEFAULTS.bp
        };
    }

    // Toolbar notice: hidden elements are only a thin marker in the grid.
    // Hidden elements in a row share one gap; each gets its slice of the
    // marker's height: [index in run, run length] or null (ADR-012).
    function hiddenRuns(flags) {
        var out = [], start = 0;
        for (var i = 0; i <= flags.length; i++) {
            if (i < flags.length && flags[i]) {
                continue;
            }
            for (var k = start; k < i; k++) {
                out[k] = [k - start, i - start];
            }
            if (i < flags.length) {
                out[i] = null;
            }
            start = i + 1;
        }
        return out;
    }

    function hiddenNotice(count, bp, i18n) {
        if (!count) {
            return '';
        }
        var key = count === 1 ? 'hiddenOne' : 'hiddenMany';
        var text = (i18n && i18n[key]) || FALLBACK_I18N[key];
        return text.replace('%d', String(count)).replace('%s', bp);
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { parseMarker: parseMarker, liAttributes: liAttributes, shouldActivate: shouldActivate, readState: readState, hiddenNotice: hiddenNotice, hiddenRuns: hiddenRuns };
        return;
    }

    // --- DOM ----------------------------------------------------------------

    if (root.__tdGridView) {
        return;
    }
    root.__tdGridView = true;

    var i18n = null;

    function storage() {
        try {
            return root.localStorage;
        } catch (e) {
            return null;
        }
    }

    function writeState(key, value) {
        try {
            root.localStorage.setItem(key, value);
        } catch (e) {
            // not persisted, still applied for this page
        }
    }

    // The record's <li>: marker → div.tl_content → li. NOT marker.closest('ul'),
    // which is the operations list.
    function rowOf(marker) {
        var content = marker.closest('.tl_content');
        var li = content && content.parentElement;
        return li && li.tagName === 'LI' ? li : null;
    }

    function isSelectMode(list) {
        return !!list.querySelector('.tl_tree_checkbox, .tl_content_right input[type="radio"], .tl_content_right input[type="checkbox"]');
    }

    function button(attrs, text, title) {
        var b = document.createElement('button');
        b.type = 'button';
        Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
        b.textContent = text;
        if (title) {
            b.title = title;
        }
        return b;
    }

    function buildToolbar() {
        var t = i18n || FALLBACK_I18N;
        var bar = document.createElement('div');
        bar.className = 'tdg-toolbar';
        bar.setAttribute('role', 'toolbar');
        bar.setAttribute('aria-label', t.toolbar || FALLBACK_I18N.toolbar);

        var modes = document.createElement('div');
        modes.className = 'tdg-toolbar__group';
        MODES.forEach(function (m) {
            var b = button({ 'data-tdg-mode': m }, t[m] || FALLBACK_I18N[m]);
            // Contao's own layout icons (server-rendered by BackendIcons,
            // light and dark variant), in front of the label.
            if (t.icons && typeof t.icons[m] === 'string') {
                b.insertAdjacentHTML('afterbegin', t.icons[m]);
            }
            modes.appendChild(b);
        });

        var bps = document.createElement('div');
        bps.className = 'tdg-toolbar__group tdg-toolbar__bp';
        BP.forEach(function (bp) {
            bps.appendChild(button({ 'data-tdg-bp': bp }, bp, (t.bp || FALLBACK_I18N.bp)[bp]));
        });

        var notice = document.createElement('span');
        notice.className = 'tdg-toolbar__notice';
        notice.setAttribute('role', 'status');

        bar.appendChild(modes);
        bar.appendChild(bps);
        bar.appendChild(notice);
        return bar;
    }

    function applyState() {
        var state = readState(storage());

        document.querySelectorAll('ul.tdg-list').forEach(function (list) {
            list.classList.toggle('tdg-grid', state.mode === 'grid');
            BP.forEach(function (bp) {
                list.classList.toggle('tdg-bp-' + bp, state.mode === 'grid' && state.bp === bp);
            });
            var items = Array.prototype.filter.call(list.children, function (li) { return li.tagName === 'LI'; });
            var runs = hiddenRuns(items.map(function (li) {
                return (' ' + (li.getAttribute('data-tdg-hidden') || '') + ' ').indexOf(' ' + state.bp + ' ') !== -1;
            }));
            items.forEach(function (li, k) {
                li.style.setProperty('--tdg-run-i', runs[k] ? String(runs[k][0]) : '0');
                li.style.setProperty('--tdg-run-n', runs[k] ? String(runs[k][1]) : '1');
            });
        });

        document.querySelectorAll('.tdg-toolbar').forEach(function (bar) {
            bar.classList.toggle('is-grid', state.mode === 'grid');
            bar.querySelectorAll('[data-tdg-mode]').forEach(function (b) {
                b.setAttribute('aria-pressed', String(b.getAttribute('data-tdg-mode') === state.mode));
            });
            bar.querySelectorAll('[data-tdg-bp]').forEach(function (b) {
                b.setAttribute('aria-pressed', String(b.getAttribute('data-tdg-bp') === state.bp));
            });
            var notice = bar.querySelector('.tdg-toolbar__notice');
            var list = bar.nextElementSibling;
            if (notice && list) {
                var count = state.mode === 'grid'
                    ? list.querySelectorAll(':scope > li[data-tdg-hidden~="' + state.bp + '"]').length
                    : 0;
                notice.textContent = hiddenNotice(count, state.bp, i18n);
                notice.title = notice.textContent;
            }
        });
    }

    function init() {
        if (!i18n) {
            var carrier = document.querySelector('.tdg-marker[data-tdg-i18n]');
            if (carrier) {
                try {
                    i18n = JSON.parse(carrier.getAttribute('data-tdg-i18n'));
                } catch (e) {
                    i18n = null;
                }
            }
        }

        var lists = [];
        document.querySelectorAll('.tdg-marker').forEach(function (marker) {
            var li = rowOf(marker);
            var list = li && li.parentElement;
            if (!list || list.tagName !== 'UL') {
                return;
            }
            if (lists.indexOf(list) === -1) {
                lists.push(list);
            }
            if (li.hasAttribute('data-tdg-done')) {
                return;
            }
            var parsed = parseMarker(marker.getAttribute('data-tdg'));
            li.setAttribute('data-tdg-done', '');
            if (!parsed) {
                return;
            }
            var a = liAttributes(parsed, i18n);
            Object.keys(a.style).forEach(function (k) { li.style.setProperty(k, a.style[k]); });
            Object.keys(a.attrs).forEach(function (k) { li.setAttribute(k, a.attrs[k]); });
        });

        lists.forEach(function (list) {
            var markers = list.querySelectorAll(':scope > li .tdg-marker').length;
            if (!shouldActivate(markers, isSelectMode(list), !!list.querySelector('.tl_content_header'))) {
                return;
            }
            list.classList.add('tdg-list');
            var prev = list.previousElementSibling;
            if (!prev || !prev.classList.contains('tdg-toolbar')) {
                list.parentNode.insertBefore(buildToolbar(), list);
            }
        });

        applyState();
    }

    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.tdg-toolbar button');
        if (!b) {
            return;
        }
        if (b.hasAttribute('data-tdg-mode')) {
            writeState(KEY_MODE, b.getAttribute('data-tdg-mode'));
        } else if (b.hasAttribute('data-tdg-bp')) {
            writeState(KEY_BP, b.getAttribute('data-tdg-bp'));
        }
        applyState();
    });

    // A hidden element's popover opens to the left when its gap marker sits
    // near the list's right edge (e.g. right after a full-width row).
    function placePopover(e) {
        var li = e.target.closest && e.target.closest('ul.tdg-grid > li[data-tdg-hidden]');
        if (!li) {
            return;
        }
        var bp = /(?:^|\s)tdg-bp-(\w+)/.exec(li.parentElement.className);
        if (!bp || (' ' + li.getAttribute('data-tdg-hidden') + ' ').indexOf(' ' + bp[1] + ' ') < 0) {
            li.classList.remove('tdg-flip');
            return;
        }
        var card = li.querySelector('.tl_content');
        var listRight = li.parentElement.getBoundingClientRect().right;
        var width = card ? card.offsetWidth : 240;
        li.classList.toggle('tdg-flip', li.getBoundingClientRect().left + width > listRight);
    }
    document.addEventListener('mouseover', placePopover);
    document.addEventListener('focusin', placePopover);

    if (document.readyState !== 'loading') {
        init();
    } else {
        document.addEventListener('DOMContentLoaded', init);
    }
    document.addEventListener('turbo:load', init);
    document.addEventListener('turbo:render', init);
    document.addEventListener('turbo:frame-load', init);

    var pending = false;
    new MutationObserver(function (mutations) {
        if (pending) {
            return;
        }
        for (var i = 0; i < mutations.length; i++) {
            for (var j = 0; j < mutations[i].addedNodes.length; j++) {
                var n = mutations[i].addedNodes[j];
                if (n.nodeType === 1 && ((n.matches && n.matches('.tdg-marker')) || (n.querySelector && n.querySelector('.tdg-marker')))) {
                    pending = true;
                    setTimeout(function () { pending = false; init(); }, 30);
                    return;
                }
            }
        }
    }).observe(document.documentElement, { childList: true, subtree: true });
})(typeof window !== 'undefined' ? window : this);
