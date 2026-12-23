# Lessons this build is held to

Each row is a fault met on an earlier project. The last column names the check that fails if it comes back.

| Fault | Rule here | Check |
|---|---|---|
| A failure counter was written in the request's transaction, so the rejection rolled it back and the limit never applied | Counters commit on their own before the rejection | test/orders.test.ts, failed attempts survive the rejection |
| A fixed idempotency key was spent by a failed call, so every retry was refused | A key is kept only when the order commits | test/orders.test.ts, a failed order can be retried |
| A session level setting leaked to other users of a pooled connection | Settings are local to a transaction | test/source.test.ts |
| Crawlers inflated the visit count | Bots are left out and events are written on the server | test/http.test.ts, a bot is not counted; the page cannot report an order |
| Malicious code was appended to build configuration files | Install scripts are off and configuration files are scanned | test/source.test.ts |
| Clickable elements had no pointer cursor or visible focus | Browser audit on desktop and phone before any handover | e2e/audit.mjs |
| A sign in changed the visitor's id and could move them between the measured groups | The visitor id stays with the browser | test/http.test.ts, signing in keeps the browser's own arm |
| The comparison group had no way to order or book, which would have decided the result in advance | Both groups can do everything, and only the assistant differs | e2e/journey.mjs, both journeys |
