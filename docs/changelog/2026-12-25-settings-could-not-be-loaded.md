## A settings page that could not be read says so

- **Settings pages no longer show the built-in values when loading fails.** They looked like the owner's own settings, and Save
  would have written them over the real ones. The page now says "These settings could not be loaded" with Try again, and nothing
  can be saved before the real values have arrived.
- **`publicSetting`** (`lib/publicSetting.ts`): called, a setting never fails, so a page can always be drawn; `.stored()` is for
  the owner's form and rejects.
- **`useSettingsRead`** (`components/admin/settings/draft.tsx`) is how every settings panel reads what is saved.
- **Test cases** in Settings > AI can be loaded again after a failure.
