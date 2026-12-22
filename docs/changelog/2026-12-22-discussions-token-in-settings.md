## Discussions token pasted in Settings

- The GitHub token for the Library's Discussions panel is now typed in Settings → Site, stored sealed like the Backup and Publish tokens, and never sent back to the browser (only its last four characters). `GET/PUT /api/admin/library/discussions/token`, both kept from the assistant.
- `GITHUB_DISCUSSIONS_TOKEN` is removed: a server that had it set needs the token pasted once. No migration (a `site_settings` row outside the public profile).
