# Partner guide

For an agency adding the assistant to a client's site and running it afterwards.

## Add it

1. Create the site key for the client's domain: npx @tensorpass/aiconnect site-key client-domain.com. The key is public and works only on that domain.
2. Choose where it goes. A page with one question suits search. A page people work on suits the side panel. A help page suits the inline chat.
3. Give it tools for the client's data. Start with tools that only read. [The shop's server](../src/mcp/shopServer.ts) is a working example.
4. On a site without React, use one script and one element. [The club page](../src/server/clubPage.ts) is a complete example.
5. Write the instructions in the client's words. Say what the assistant must never invent, and what to do when it does not know.

## Before launch

- Ask the client's twenty hardest questions and have the client judge the answers.
- Decline an order, repeat one and change one after approval. None may buy anything.
- Sign in as one customer and ask for another customer's orders.
- Open every page on a phone, and in every language.
- Sign in as a customer without an AI account and ask for your orders. Free answers must have no tool that reads them.
- Run AI Connect's attack tests against the site.

## Explain it to the client

| They ask | Answer |
|---|---|
| Who pays for the AI? | Each visitor uses their own AI account. The first answers are free. |
| Can it change a price or give a discount? | No. Prices come from your shop. |
| Can it order by mistake? | An order needs the customer's passkey for that exact order. |
| Do you store the conversations? | The shop stores counts, such as a question sent or an order placed, and no text. |
| What if it is wrong about a part? | The shop's own check appears under each answer it is used for. That check is the one to trust. |

## Keep it current

Run npm run check-sdk each week. When a new release is out, read its notes, install it, run npm run check, and try one real question by hand before it goes live. The included workflow does the weekly check by itself.

## When something goes wrong

| What you see | Look at |
|---|---|
| No free answers on a new site | The site key's domain must match the address in the browser |
| The chat says a tool failed | The server's log for that time, then the tool with the same input |
| Safety settings seem ignored | The browser console. One unknown field makes the script version drop them all |
| "Too many requests" | The limit is 60 requests a minute for each address |
