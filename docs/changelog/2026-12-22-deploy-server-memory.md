## Server builds check memory first, and installing the deploy agent builds nothing
- `deploy-manual.sh` stops before building when less than 5 GB of memory and swap is free: the app's compile peaks near 3.8 GB, so a 4 GB box would starve its other sites or kill the compiler.
- `install-deploy-agent.sh` restarts the API on the image it is already running instead of building it again.
- DEPLOY.md gives the swap commands for a small server.
