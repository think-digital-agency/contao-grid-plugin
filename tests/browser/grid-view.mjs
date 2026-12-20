// Browser acceptance for the back-end grid view (see tests/browser/README.md).
//
//   TDG_USER=… TDG_PASSWORD=… node tests/browser/grid-view.mjs --base http://localhost:8080 [--shots dir]
//
// Needs a Contao install with this bundle and tests/browser/seed.sql loaded.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let playwright;
try {
    playwright = require('playwright');
} catch {
    playwright = require(`${execSync('npm root -g').toString().trim()}/playwright`);
}

const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : fallback;
};
const BASE = arg('--base', 'http://localhost:8080').replace(/\/$/, '');
const SHOTS = arg('--shots', null);
const ARTICLE = 990001;
const LIST = `${BASE}/contao?do=article&table=tl_content&id=${ARTICLE}`;
const BPS = ['xs', 'sm', 'md', 'lg', 'xl'];
const GAP = 8;

let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
    if (!ok) failed++;
};

if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

const browser = await playwright.chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
// Only errors from this bundle's scripts fail the run; others (e.g. a theme's
// editor plugin) are reported as warnings.
const errors = [];
const foreignErrors = [];
page.on('pageerror', (e) => ((e.stack || '').includes('contaogridplugin') ? errors : foreignErrors).push(e.message));

await page.goto(`${BASE}/contao/login`);
await page.fill('input[name=username]', process.env.TDG_USER || 'tdgtest');
await page.fill('input[name=password]', process.env.TDG_PASSWORD || '');
await Promise.all([page.waitForNavigation(), page.click('button[type=submit]')]);

// Live Preview (if installed) narrows the list; collapse it for stable widths.
const openList = async () => {
    await page.goto(LIST);
    await page.waitForSelector('.tdg-toolbar');
};
const setMode = async (mode) => page.click(`.tdg-toolbar [data-tdg-mode="${mode}"]`);
const setBp = async (bp) => page.click(`.tdg-toolbar [data-tdg-bp="${bp}"]`);

// Rows by headline text (seed.sql) → {width, left, top} relative to the list.
const rows = () => page.evaluate(() => {
    const list = document.querySelector('ul.tdg-list');
    const lr = list.getBoundingClientRect();
    const out = { _width: lr.width };
    list.querySelectorAll(':scope > li').forEach((li) => {
        const label = (li.querySelector('.cte_preview h3') || li.querySelector('.cte_type'))?.textContent.trim() || '';
        const r = li.getBoundingClientRect();
        out[label] = { width: r.width, left: r.left - lr.left, top: r.top - lr.top, display: getComputedStyle(li).display };
    });
    return out;
});
const expected = (W, span) => (W + GAP) * span / 12 - GAP;
const near = (a, b) => Math.abs(a - b) <= 2;

// 1 — off = unchanged
await page.evaluate(() => localStorage.clear());
await openList();
const off = await page.evaluate(() => ({
    grid: !!document.querySelector('.tdg-grid'),
    toolbars: document.querySelectorAll('.tdg-toolbar').length,
    hint: [...document.querySelectorAll('.tl_gray')].some((e) => e.textContent.trim() === 'col-md-6'),
    rowsInList: document.querySelectorAll('ul.tdg-list > li').length,
    markers: document.querySelectorAll('.tdg-marker').length,
}));
check('1 off: no grid classes, one toolbar', !off.grid && off.toolbars === 1, JSON.stringify(off));
check('1 off: class hint col-md-6 visible (primary operation)', off.hint);
check('1 off: every row is a direct child of the list (wrapper previews balanced)', off.rowsInList === off.markers, `${off.rowsInList} rows / ${off.markers} markers`);
await shot(page, 'off');

// 2 — widths per breakpoint
await setMode('grid');
const spans = {
    'Ohne Klasse': [12, 12, 12, 12, 12],
    'Halb A md-6': [12, 12, 6, 6, 6],
    'lg-4 offset lg-2': [12, 12, 12, 4, 4],
    'CSS-Feld col-md-3': [12, 12, 3, 3, 3],
    'Im Wrapper md-6 A': [12, 12, 6, 6, 6],
    // 6 + 8 > 12: cut at the row's edge, badge warns (ADR-013)
    'md-8 offset md-6': [12, 12, 6, 6, 6],
};
for (const [i, bp] of BPS.entries()) {
    await setBp(bp);
    const r = await rows();
    const W = r._width;
    for (const [label, perBp] of Object.entries(spans)) {
        const row = r[label];
        check(`2 ${bp}: "${label}" = ${perBp[i]}/12`, row && near(row.width, expected(W, perBp[i])), row ? `${row.width.toFixed(1)} vs ${expected(W, perBp[i]).toFixed(1)}` : 'row not found');
    }
    const wrapper = Object.entries(r).find(([k]) => k.includes('Wrapper Start'));
    check(`2 ${bp}: wrapper start is full width`, wrapper && near(wrapper[1].width, W));
    await shot(page, `grid-${bp}`);
}
await setBp('md');
{
    const r = await rows();
    const a = r['Halb A md-6'], b = r['Halb B md-6'], o = r['md-8 offset md-6'];
    check('2 md: two md-6 elements share one row', a && b && near(a.top, b.top) && b.left > a.left);
    check('2 md: md-8 + offset 6 wraps to its own row with offset', o && near(o.left, (r._width + GAP) * 6 / 12) && o.top > a.top);
    const over = await page.locator('ul.tdg-list > li', { hasText: 'md-8 offset md-6' }).first().evaluate((el) => {
        const list = el.parentElement.getBoundingClientRect();
        return { right: el.getBoundingClientRect().right - list.right, badge: getComputedStyle(el, '::after').content };
    });
    check('2 md: span + offset over 12 ends at the list edge, badge warns', over.right < 1 && over.badge.includes('6 + 8/12 · über 12'), JSON.stringify(over));
}

// 3 — hidden: a marker in the gap, no space taken (ADR-012)
{
    const find = "[...document.querySelectorAll('ul.tdg-list > li')].find((l) => l.textContent.includes('Ausgeblendet ab md'))";
    const state = () => page.evaluate((find) => {
        const li = eval(find);
        const card = li.querySelector('.tl_content');
        return {
            hidden: li.getAttribute('data-tdg-hidden'),
            width: li.getBoundingClientRect().width,
            marker: getComputedStyle(li, '::before').content,
            popover: getComputedStyle(card).opacity,
            badge: getComputedStyle(li, '::after').display === 'none' ? '' : getComputedStyle(li, '::after').content,
            notice: document.querySelector('.tdg-toolbar__notice').textContent,
            x: li.getBoundingClientRect().left,
            y: li.getBoundingClientRect().top,
        };
    }, find);
    const s = await state();
    check('3 md: hidden element takes no width, shows a gap marker', s.hidden === 'md lg xl' && s.width < 1 && s.marker === '""' && s.popover === '0', JSON.stringify(s));
    check('3 md: toolbar notice counts the hidden element', /^1 Element bei md ausgeblendet/.test(s.notice), s.notice);
    await page.evaluate((find) => eval(find).previousElementSibling.scrollIntoView({ block: 'center', behavior: 'instant' }), find);
    const at = await state();
    await page.mouse.move(at.x - 4, at.y + 6);
    const hover = await state();
    check('3 md: hover opens the card with "ausgeblendet ab md"', hover.popover === '1' && hover.badge.includes('ausgeblendet ab md'), JSON.stringify(hover));
    const inside = await page.evaluate((find) => {
        const card = eval(find).querySelector('.tl_content').getBoundingClientRect();
        const list = document.querySelector('ul.tdg-list').getBoundingClientRect();
        const badge = getComputedStyle(eval(find), '::after');
        return card.right <= list.right + 1 && card.left >= list.left - 1 && badge.right !== 'auto';
    }, find);
    check('3 md: the popover stays inside the list', inside);
    await page.mouse.move(0, 0);
    await page.evaluate((find) => [...eval(find).querySelectorAll('.tl_content a[href], .tl_content button')].find((e) => e.getClientRects().length).focus(), find);
    check('3 md: keyboard focus opens the card too', (await state()).popover === '1');
    await page.evaluate(() => document.activeElement.blur());
    await setBp('sm');
    const sm = await state();
    check('3 sm: same element shows normally (6/12), notice empty', sm.badge.includes('6/12') && sm.width > 50 && sm.notice === '', JSON.stringify(sm));
}

// 4 — drag & drop in the grid
await setBp('lg');
{
    // Contao 6: <li data-id="N">, Contao 5.3: <li id="li_N">
    const order = () => page.evaluate(() => [...document.querySelectorAll('ul.tdg-list > li')].map((l) => l.dataset.id || l.id.replace(/^li_/, '')));
    const before = await order();
    const src = page.locator('ul.tdg-list > li').nth(1).locator('.drag-handle');
    const dst = page.locator('ul.tdg-list > li').nth(3);
    const s = await src.boundingBox();
    const d = await dst.boundingBox();
    await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
        await page.mouse.move(s.x + (d.x + d.width * 0.8 - s.x) * i / 12, s.y + (d.y + d.height / 2 - s.y) * i / 12);
        await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(1200);
    await openList();
    const after = await order();
    check('4 drag & drop in the grid is saved', after.join() !== before.join() && after.indexOf(before[1]) > after.indexOf(before[2]), `${before.slice(0, 5)} → ${after.slice(0, 5)}`);
    // restore the original order for repeat runs
    await page.request.get(`${BASE}/contao?do=article&table=tl_content&id=${ARTICLE}`);
}

// 5 — compact card
{
    await setBp('lg');
    const li = page.locator('ul.tdg-list > li', { hasText: 'Kompakt lg-1 #1' }).first();
    // Contao 6 folds the operations into a ⋯ menu; Contao 5.3 has none and
    // shows plain links, of which a compact card keeps edit (ADR-015).
    const hasMenu = (await li.locator('.operations-menu-container').count()) > 0;
    const state = await li.evaluate((el) => {
        const preview = el.querySelector('.cte_content, .cte_preview');
        const right = el.querySelector('.tl_content_right');
        return {
            preview: preview ? getComputedStyle(preview).display : 'missing',
            overflow: right ? right.scrollHeight > 40 : null,
        };
    });
    check('5 compact card hides the preview, operations fit one line', state.preview === 'none' && state.overflow === false, JSON.stringify(state));

    // Guards the CSS that keeps an action in compact cards: if Contao changes
    // that markup, narrow cards would lose every action — so the edit link
    // must really be reachable and really work.
    let edit;
    if (hasMenu) {
        const menuButton = li.locator('.operations-menu-container > button');
        check('5 ⋯ button is visible in the compact card', await menuButton.isVisible().catch(() => false));
        await menuButton.click({ timeout: 3000 }).catch(() => {});
        edit = li.locator('.operations-menu a[href*="act=edit"]').first();
    } else {
        edit = li.locator('.tl_content_right > a.edit').first();
    }
    const editVisible = await edit.isVisible().catch(() => false);
    check(`5 ${hasMenu ? '⋯ menu opens and shows' : 'card shows'} a visible edit link`, editVisible);
    await shot(page, 'compact');
    if (editVisible) {
        await Promise.all([page.waitForURL(/act=edit/, { timeout: 10000 }).catch(() => {}), edit.click()]);
        check('5 the edit link opens the edit form', /act=edit/.test(page.url()), page.url());
        await page.goBack();
        await page.waitForSelector('.tdg-toolbar');
    } else {
        check('5 the edit link opens the edit form', false, 'no visible edit link');
        await page.keyboard.press('Escape');
    }
}

// 6 — Turbo navigation away and back
{
    await openList();
    await page.getByRole('link', { name: /^(Zurück|Back)$/ }).first().click();
    await page.waitForURL((u) => !u.search.includes('table=tl_content'));
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForSelector('.tdg-toolbar');
    await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ toolbars: document.querySelectorAll('.tdg-toolbar').length, grid: !!document.querySelector('ul.tdg-grid.tdg-bp-lg') }));
    check('6 Turbo back: one toolbar, state grid/lg kept', s.toolbars === 1 && s.grid, JSON.stringify(s));
}

// 7 — copy + paste (Contao 6: POST forms, Contao 5.3: links; then the list with the clipboard active)
{
    await openList();
    const before = await page.locator('ul.tdg-list > li').count();
    const trigger = (match) => page.evaluate((m) => {
        const el = [...document.querySelectorAll('ul.tdg-list form, ul.tdg-list a')].find((e) => {
            const url = e.getAttribute('action') || e.getAttribute('href') || '';
            return m.every((part) => url.includes(part));
        });
        if (!el) return false;
        el.tagName === 'FORM' ? el.requestSubmit() : el.click();
        return true;
    }, match);
    const copied = await trigger(['act=paste', 'mode=copy']);
    // Contao 6 redirects back to the list with the clipboard active.
    await page.waitForURL(/rt=|act=paste/);
    await page.waitForSelector('ul.tdg-list');
    const pasteState = await page.evaluate(() => ({ toolbar: !!document.querySelector('.tdg-toolbar'), grid: !!document.querySelector('ul.tdg-grid') }));
    check('7 clipboard mode keeps the grid view', pasteState.toolbar && pasteState.grid, JSON.stringify(pasteState));
    const pasted = await page.evaluate(() => {
        const el = [...document.querySelectorAll('ul.tdg-list a, ul.tdg-list form')].find((e) => {
            const url = e.getAttribute('href') || e.getAttribute('action') || '';
            return url.includes('act=copy') && url.includes('mode=1');
        });
        if (!el) return false;
        el.tagName === 'FORM' ? el.requestSubmit() : el.click();
        return true;
    });
    await page.waitForTimeout(1200);
    await openList();
    const after = await page.locator('ul.tdg-list > li').count();
    const undone = await page.locator('ul.tdg-list > li:not([data-tdg-done])').count();
    check('7 paste: list grew by one and every row is laid out', copied && pasted && after === before + 1 && undone === 0, `copied ${copied}, pasted ${pasted}, ${before} → ${after}, unprocessed ${undone}`);
}

// 8 — select mode
{
    await page.goto(`${LIST}&act=select`);
    await page.waitForTimeout(800);
    const s = await page.evaluate(() => ({ toolbar: !!document.querySelector('.tdg-toolbar'), grid: !!document.querySelector('.tdg-grid') }));
    check('8 select mode: no toolbar, no grid', !s.toolbar && !s.grid, JSON.stringify(s));
}

// 10 — edit widget: hide md cascades upward
{
    await openList();
    const id = await page.evaluate(() => {
        const li = [...document.querySelectorAll('ul.tdg-list > li')].find((l) => l.textContent.includes('Ausgeblendet ab md'));
        return li.dataset.id || li.id.replace(/^li_/, '');
    });
    await page.goto(`${BASE}/contao?do=article&table=tl_content&id=${id}&act=edit`);
    await page.waitForSelector('.w-gs__brow');
    const hidden = await page.evaluate(() => [...document.querySelectorAll('.w-gs__brow')].map((r) => r.classList.contains('is-hidden')));
    check('10 edit preview: md, lg, xl hidden; xs, sm visible', JSON.stringify(hidden) === JSON.stringify([false, false, true, true, true]), JSON.stringify(hidden));

    // The preview reads the CSS class field live, like the list's grid view
    // (u-hidden, offsets; the plugin's own values win). Not saved.
    if (!(await page.locator('#ctrl_cssID_1').isVisible())) {
        // the field sits in a collapsed legend ("expert settings"): open it
        await page.locator('fieldset', { has: page.locator('#ctrl_cssID_1') }).locator('legend').first().click();
    }
    await page.fill('#ctrl_cssID_1', 'u-hidden@xs-down offset-sm-3');
    const live = await page.evaluate(() => [...document.querySelectorAll('.w-gs__brow')].map((r) => (r.classList.contains('is-hidden') ? 'x' : r.querySelector('i').textContent)));
    check('10 edit preview follows the CSS class field as you type', live[0] === 'x' && live[1] === '3 + 6 / 12' && live[2] === 'x', JSON.stringify(live));
}

// 11 — header fits its card (long class hint, ADR-012 follow-up)
{
    await openList();
    await setMode('grid');
    for (const bp of BPS) {
        await setBp(bp);
        const over = await page.evaluate((b) => [...document.querySelectorAll('ul.tdg-list > li')]
            .filter((li) => !(li.getAttribute('data-tdg-hidden') || '').split(' ').includes(b))
            .map((li) => {
                const card = li.querySelector('.tl_content').getBoundingClientRect();
                const parts = [...li.querySelectorAll('.inside > *')].map((e) => e.getBoundingClientRect().right);
                return { name: li.textContent.replace(/\s+/g, ' ').trim().slice(0, 30), by: Math.round(Math.max(...parts) - card.right) };
            })
            .filter((x) => x.by > 1), bp);
        check(`11 ${bp}: no card's header or preview runs out of the card`, over.length === 0, JSON.stringify(over.slice(0, 3)));
        const overlap = await page.evaluate((b) => [...document.querySelectorAll('ul.tdg-list > li')]
            .filter((li) => !(li.getAttribute('data-tdg-hidden') || '').split(' ').includes(b))
            .map((li) => {
                const type = li.querySelector('.cte_type');
                const right = li.querySelector('.tl_content_right');
                if (!type || !right || getComputedStyle(type).display === 'none') {
                    return null;
                }
                return { name: li.textContent.replace(/\s+/g, ' ').trim().slice(0, 30), by: Math.round(type.getBoundingClientRect().right - right.getBoundingClientRect().left) };
            })
            .filter((x) => x && x.by > 1), bp);
        check(`11 ${bp}: operations never cover the type label`, overlap.length === 0, JSON.stringify(overlap.slice(0, 3)));
    }
}

// 12 — hovering a visible card at a row's end moves nothing
{
    await setBp('lg');
    const li = page.locator('ul.tdg-list > li', { hasText: 'Kompakt lg-1 #12' }).first();
    const at = () => li.evaluate((el) => Math.round(el.querySelector('.tl_content').getBoundingClientRect().left));
    const before = await at();
    await li.hover();
    await page.waitForTimeout(200);
    const after = await at();
    check('12 hover on the last card of a row keeps it in place', before === after, `${before} → ${after}`);
}

// 13 — switching list ↔ grid keeps the first card where it is
{
    const top = () => page.locator('ul.tdg-list > li').first().evaluate((el) => el.querySelector('.tl_content').getBoundingClientRect().top);
    await setMode('list');
    await page.waitForTimeout(300);
    const list = await top();
    await setMode('grid');
    await page.waitForTimeout(300);
    const grid = await top();
    check('13 switching list → grid keeps the first card in place', Math.abs(list - grid) < 1, `${list.toFixed(1)} → ${grid.toFixed(1)}`);
}

// 9 — console
check('9 no JavaScript errors from this bundle', errors.length === 0, errors.join(' | '));
[...new Set(foreignErrors)].forEach((m) => console.log(`⚠ JavaScript error outside this bundle: ${m}`));

await page.evaluate(() => localStorage.clear()).catch(() => {});
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
