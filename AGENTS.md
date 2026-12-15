## Validation

- Before finishing code changes, run `pnpm check`, and `pnpm test` for the tests.

## Tests

- A new input for a behavior that has a test is a row in that test's table, not a new test.
- Keep a test for a review finding only if it failed before the fix, checks something a user or a caller can see, and no other test catches the same break.
- Use a browser only for real parsing, layout, focus, CSS or a CSP (packages/react: all in Chromium, below). Test the rest in Node or jsdom, and never run the same cases in both.
- packages/react tests run in Chromium (Vitest browser mode with Playwright): its components own layout, focus and editing. `tests/scroller.test.tsx` runs in WebKit too. Use locators and retrying assertions (`expect.element`, `expect.poll`), never fixed waits.
- Never compute an expected value with the code under test, its constants included: write it out.

## Pull requests

- Required: before you open or edit a pull request, write its title, a blank line and its body to a file, run `node scripts/lint-messages.mjs <file>`, and fix every error. CI runs the same check on the title, the body and every commit message.
