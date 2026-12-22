## Deploy can be switched on from Settings
- Settings → Deploy takes a GitHub token (Actions: read and write) and "Deploy latest" then works with no login to the server.
- The token is sealed like the backup token. `GITHUB_DEPLOY_TOKEN` in `.env` is removed.
- The panel shows the running commit even without the server agent; roll back and the log still need the agent.
