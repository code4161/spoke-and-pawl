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
| Reading a comparison again and again until it looks good made healthy cases fail or win by chance | The number of visitors is fixed first and the result is read once on them | test/server.test.ts, results count people once |
| A stored language disagreed with the address and sent visitors in a loop | The address alone names the language | test/i18n.test.ts, the address alone names the language |
| Every translated page came out in English when the server was bound to 127.0.0.1 | Addresses are mapped in next.config.ts, not in the proxy | e2e/hosts.sh |
| Arabic pages drew the cassette size 11-28 as 28-11 | Sizes, dates and signed numbers keep their own direction | test/i18n.test.ts and e2e/audit.mjs |
| A lost database connection could end the server | The pool handles the loss and drops the connection | test/postgres.test.ts, losing the database connections |
| The shop's own input and header styles reached into the assistant's search bar and drew a box inside a box | Page styles leave out the assistant's elements, which take their look from its tokens | seen in screenshots, no automatic check |
| Customers could book a repair but could not see or cancel it without the assistant | Every booking is listed with a cancel button on the account page | test/server.test.ts, the calendar shows the benches left; e2e/journey.mjs |
| A signed in customer's chat, which can list their orders and repairs, could be answered by free models that may train on it | Free answers reach the two public tools alone. Orders and repairs open when the rider's own AI account answers | test/shopTools.test.ts; e2e/journey.mjs |
| A more specific style rule painted every second choice button in the colour of the first | Second choices are checked for the first one's fill | e2e/audit.mjs |
| The guards' visible tools were taken for a permission, so the search bar and the partner page could reach a signed in customer's orders and bookings | Places that only read connect to an address that offers the public tools alone | test/http.test.ts, the public address |
| The partner page's guards held one unknown field and the component dropped them all with a console warning | The audit waits for the component and fails on any console warning | e2e/audit.mjs |
| The account page offered create and sign in side by side, so a new visitor who chose sign in met an empty passkey prompt | One door at a time: sign in for a browser that has opened an account before, create for any other, and both return to the page that asked | e2e/journey.mjs |
| Free answers stopped at sign in, so a rider who made an account lost the assistant | The limit moved from the person to the tools, and a line under the chat says what an own AI account adds | e2e/journey.mjs, free answers after sign in |
| The home page used the search bar, which starts again at each question, so nobody could follow up | The home page has a chat. The search bar answers in the parts list when a search finds nothing | e2e/journey.mjs |
