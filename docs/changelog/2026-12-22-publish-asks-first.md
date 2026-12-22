## Publish asks first
- Publishing from the Library (one row or many), the Calendar and ⌘K now asks first and says how many readers will be emailed, with a switch to publish without emailing. Before, one click emailed the whole list.
- The count comes from `POST /api/admin/newsletter/audience`: each reader once, readers who already got the post left out, digest readers named apart, posts with email switched off named too.
- `PUT /api/admin/docs/{slug}/lifecycle` takes `email` (default true), so "publish without emailing" is decided per publish and does not change the post's own switch.
- `Switch` moved to `components/ui/Switch.tsx`, because the confirm dialog uses it too.
