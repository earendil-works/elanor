Here's the upgrade checklist, in order:

- [x] Back up the database with `pg_dump --format=custom`
- [x] Note the current version from `app --version`
- [x] Read the [upgrade notes](https://example.com/upgrade) for **breaking changes**
- [x] Stop the background workers
- [ ] Put the site into *maintenance mode*
- [ ] Pull the new release tag
- [ ] Install dependencies with `pnpm install --frozen-lockfile`
- [ ] Run the migrations: `app migrate --plan` first, then `app migrate`
- [ ] Check that the `users` table has the new `locale` column
- [ ] Rebuild the search index
- [ ] Clear the cache with `app cache:clear`
- [ ] Restart the web servers **one at a time**
- [ ] Restart the background workers
- [ ] Watch the error rate on the [dashboard](https://example.com/dashboard) for ten minutes
- [ ] Take the site out of maintenance mode
- [ ] Send the release notes to @support
- Keep the backup for **at least** a week
- If a migration fails, restore with `pg_restore --clean`
- Write down anything that went wrong, *however small*
- Ask in [the channel](https://example.com/chat) when unsure
- Update the runbook with what changed
- Close the upgrade ticket

Tick each step as you go.
