import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { hideClass } = require('../../public/backend/grid-effective.js');

test('hideClass(): xs is plain d-none, like the PHP side', () => {
    assert.equal(hideClass('xs'), 'd-none');
    assert.equal(hideClass('md'), 'd-md-none');
});
