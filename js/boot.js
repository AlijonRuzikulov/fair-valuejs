/* The start of the panel: the server (if there is one), the signed-in person, the data; then the first page.
   A file of its own, not a script inside index.html: the Content-Security-Policy of server/index.js allows no inline scripts. */
Promise.all([FV.Server.load(), FV.Account.load()]).then(FV.Sync.load).then(FV.start);
