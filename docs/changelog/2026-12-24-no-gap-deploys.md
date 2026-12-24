## The site keeps answering during a deploy
- A deploy starts the new page server beside the old one and stops the old one once the new one has shown the home page; before, both were stopped first and Cloudflare showed its own error for about 14 seconds.
- Requests to the API wait at the gateway for the second or two its replacement takes, those the page server makes included.
- The scripts and stylesheets of the last week's versions stay on the server, so a page that was open before a deploy still finds its files.
- A changed Caddyfile is read by the running gateway instead of a new container, so the other sites on the server are not cut off. It moved to `gateway/Caddyfile`.
- The runner stops when Docker asks it to; it ignored that, and every deploy waited ten seconds for it.
- The gateway may use 128 MB instead of 64: at 64 it was ended for lack of memory in the trial, and it stands in front of every site.
