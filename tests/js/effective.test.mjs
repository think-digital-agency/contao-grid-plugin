import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { effective } = require('../../public/backend/grid-effective.js');

const BP = ['xs', 'sm', 'md', 'lg', 'xl'];
const cases = JSON.parse(readFileSync(new URL('../Fixtures/layout-cases.json', import.meta.url), 'utf8'));

function row(setting) {
    const values = (setting && setting[0]) || {};
    return Object.fromEntries(BP.map((bp) => [bp, values[bp] || '']));
}

for (const c of cases.filter((c) => c.js)) {
    test(`effective(): ${c.name}`, () => {
        const result = effective(row(c.row.dma_simplegrid_columnsettings), row(c.row.dma_simplegrid_offsetsettings));
        const actual = Object.fromEntries(result.map((e) => [e.bp, [e.span, e.off, e.hidden ? 1 : 0]]));
        assert.deepEqual(actual, c.expect);
    });
}
