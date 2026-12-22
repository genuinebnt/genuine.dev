## Backup test uses a topic that still exists
- `tests/sample_content_and_backup.rs` edited the retired `rust` topic, so one test failed on master and stopped backend deploys. It now uses `systems`.
