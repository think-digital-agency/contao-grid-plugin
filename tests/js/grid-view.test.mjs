import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const view = require('../../public/backend/grid-view.js');

const I18N = { hiddenFrom: 'ausgeblendet ab %s' };
const full = { xs: [12, 0, 0], sm: [12, 0, 0], md: [12, 0, 0], lg: [12, 0, 0], xl: [12, 0, 0] };

function marker(bp, w = 0) {
    return JSON.stringify({ w, bp: { ...full, ...bp } });
}

test('parseMarker reads the PHP marker', () => {
    const parsed = view.parseMarker(marker({ md: [6, 2, 0] }));
    assert.equal(parsed.wrapper, false);
    assert.deepEqual(parsed.bp.md, { span: 6, off: 2, hidden: false });
    assert.deepEqual(parsed.bp.xs, { span: 12, off: 0, hidden: false });
});

test('parseMarker returns null for broken or incomplete JSON', () => {
    assert.equal(view.parseMarker('{'), null);
    assert.equal(view.parseMarker('{"w":0}'), null);
    assert.equal(view.parseMarker(''), null);
});

test('liAttributes sets span/offset variables and labels per breakpoint', () => {
    const a = view.liAttributes(view.parseMarker(marker({ md: [6, 0, 0], lg: [6, 2, 0], xl: [6, 2, 0] })), I18N);
    assert.equal(a.style['--tdg-span-md'], '6');
    assert.equal(a.style['--tdg-off-lg'], '2');
    assert.equal(a.style['--tdg-span-xs'], '12');
    assert.equal(a.attrs['data-tdg-label-md'], '6/12');
    assert.equal(a.attrs['data-tdg-label-lg'], '2 + 6/12');
    assert.equal(a.attrs['data-tdg-hidden'], '');
    assert.equal(a.attrs['data-tdg-wrapper'], undefined);
});

test('liAttributes marks hidden breakpoints with the first hidden one in the label', () => {
    const a = view.liAttributes(view.parseMarker(marker({ md: [6, 0, 1], lg: [6, 0, 1], xl: [6, 0, 1] })), I18N);
    assert.equal(a.attrs['data-tdg-hidden'], 'md lg xl');
    assert.equal(a.attrs['data-tdg-label-lg'], 'ausgeblendet ab md');
    assert.equal(a.attrs['data-tdg-label-sm'], '12/12');
});

test('liAttributes flags wrappers', () => {
    const a = view.liAttributes(view.parseMarker(marker({}, 1)), I18N);
    assert.equal(a.attrs['data-tdg-wrapper'], '1');
});

test('shouldActivate only for plain sortable lists with markers', () => {
    assert.equal(view.shouldActivate(0, false, false), false);
    assert.equal(view.shouldActivate(3, true, false), false);
    assert.equal(view.shouldActivate(3, false, true), false);
    assert.equal(view.shouldActivate(3, false, false), true);
});

test('readState falls back to list/lg for missing or invalid values', () => {
    assert.deepEqual(view.readState({ getItem: () => 'nonsense' }), { mode: 'list', bp: 'lg' });
    assert.deepEqual(view.readState({ getItem: () => null }), { mode: 'list', bp: 'lg' });
    assert.deepEqual(view.readState(null), { mode: 'list', bp: 'lg' });
    const store = { 'tdgGrid.mode': 'grid', 'tdgGrid.bp': 'md' };
    assert.deepEqual(view.readState({ getItem: (k) => store[k] }), { mode: 'grid', bp: 'md' });
});

test('readState survives a storage that throws (privacy mode)', () => {
    assert.deepEqual(view.readState({ getItem: () => { throw new Error('denied'); } }), { mode: 'list', bp: 'lg' });
});

const RANGE_I18N = { hidden: 'ausgeblendet', hiddenFrom: 'ausgeblendet ab %s', hiddenUntil: 'ausgeblendet bis %s', hiddenRange: 'ausgeblendet %s–%s' };

test('liAttributes names the hidden range a breakpoint sits in', () => {
    const until = view.liAttributes(view.parseMarker(marker({ xs: [12, 0, 1], sm: [12, 0, 1], md: [12, 0, 1] })), RANGE_I18N);
    assert.equal(until.attrs['data-tdg-label-sm'], 'ausgeblendet bis md');
    assert.equal(until.attrs['data-tdg-label-lg'], '12/12');

    const all = view.liAttributes(view.parseMarker(marker({ xs: [12, 0, 1], sm: [12, 0, 1], md: [12, 0, 1], lg: [12, 0, 1], xl: [12, 0, 1] })), RANGE_I18N);
    assert.equal(all.attrs['data-tdg-label-md'], 'ausgeblendet');

    const range = view.liAttributes(view.parseMarker(marker({ sm: [12, 0, 1], md: [12, 0, 1] })), RANGE_I18N);
    assert.equal(range.attrs['data-tdg-label-md'], 'ausgeblendet sm–md');

    const split = view.liAttributes(view.parseMarker(marker({ xs: [12, 0, 1], lg: [12, 0, 1], xl: [12, 0, 1] })), RANGE_I18N);
    assert.equal(split.attrs['data-tdg-label-xs'], 'ausgeblendet bis xs');
    assert.equal(split.attrs['data-tdg-label-xl'], 'ausgeblendet ab lg');
});

const NOTICE_I18N = { hiddenOne: '1 Element bei %s ausgeblendet', hiddenMany: '%d Elemente bei %s ausgeblendet' };

test('hiddenNotice: nothing when no element is hidden, singular and plural otherwise', () => {
    assert.equal(view.hiddenNotice(0, 'lg', NOTICE_I18N), '');
    assert.equal(view.hiddenNotice(1, 'lg', NOTICE_I18N), '1 Element bei lg ausgeblendet');
    assert.equal(view.hiddenNotice(3, 'md', NOTICE_I18N), '3 Elemente bei md ausgeblendet');
    assert.match(view.hiddenNotice(2, 'sm', null), /2 .*sm/);
});

test('liAttributes clamps span + offset over 12 to the row and flags it', () => {
    const a = view.liAttributes(view.parseMarker(marker({ md: [8, 6, 0], lg: [8, 6, 0], xl: [6, 6, 0] })), { overflow: 'über 12' });
    assert.equal(a.style['--tdg-span-md'], '6', 'span is cut to 12 - offset');
    assert.equal(a.style['--tdg-off-md'], '6');
    assert.equal(a.attrs['data-tdg-label-md'], '6 + 8/12 · über 12', 'the badge keeps the configured span');
    assert.equal(a.attrs['data-tdg-label-xl'], '6 + 6/12', 'exactly 12 is fine');
    assert.equal(a.attrs['data-tdg-over'], 'md lg');
});

test('liAttributes sets no overflow flag when every row fits', () => {
    const a = view.liAttributes(view.parseMarker(marker({ md: [6, 6, 0] })), I18N);
    assert.equal(a.attrs['data-tdg-over'], undefined);
});

test('hiddenRuns: position and length of each run of hidden elements', () => {
    assert.deepEqual(view.hiddenRuns([false, true, false]), [null, [0, 1], null]);
    assert.deepEqual(view.hiddenRuns([true, true, false, true, true, true]), [[0, 2], [1, 2], null, [0, 3], [1, 3], [2, 3]]);
    assert.deepEqual(view.hiddenRuns([]), []);
});
