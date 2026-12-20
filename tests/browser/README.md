# Browser acceptance: back-end grid view

Checks the grid view of the element list in a real Contao back end
(widths per breakpoint, hidden elements, drag & drop, compact cards, Turbo
navigation, copy/paste, select mode, edit preview, JS errors). Unit tests
cover the calculation (`vendor/bin/phpunit`, `node --test tests/js/*.test.mjs`);
this script covers what only a browser shows.

1. A Contao 5.3+/6 install with this bundle (the script handles both: Contao 6
   POST forms / ⋯ menu / `data-id`, Contao 5.3 links / inline operations /
   `id="li_N"`; 59 checks on 6, 58 on 5.3 — no ⋯ button there) (e.g. the Design+ dev Docker, where
   it is the submodule `packages/contao-grid-plugin-bundle`), assets installed,
   cache warmed up.
2. Load the test article (fixed ids 990001+, idempotent, page id 2):
   `mysql … < tests/browser/seed.sql`
3. A back-end admin: `bin/console contao:user:create --admin …`
4. Run (Playwright is resolved locally or from the global npm root):

       TDG_USER=… TDG_PASSWORD=… node tests/browser/grid-view.mjs --base http://localhost:8080 [--shots ./shots]

Exit code 0 and `all checks passed` = accepted. The script copies one element
(check 7) and reorders two (check 4): reload `seed.sql` before a repeat run.
JavaScript errors from other bundles or the theme are printed as `⚠` warnings
and do not fail the run.
