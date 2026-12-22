## The offline page works after a first visit

- A reader who had only opened one page and then lost the connection saw "Something broke on our side" instead of the offline page: the page was saved ahead of time but not its script file. The service worker now saves every file the page names (`public/sw.js`). Posts already saved on a device stay.
- A server error, such as during a deploy, is no longer saved, so it cannot replace a post kept for offline reading.
