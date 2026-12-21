## The five Start a post routes are classified for the assistant
- `/admin/ai/start/{facts,question,outlines,section,promise}` are listed as excluded in `admin_ops.rs` (they propose to the open panel and write nothing), so `every_admin_operation_is_a_read_planned_or_excluded_exactly_once` passes again.
