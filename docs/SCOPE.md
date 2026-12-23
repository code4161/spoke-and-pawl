# Project scope: an assistant for a parts shop

For the shop's owner and the person managing the project. It follows the [website audit](AUDIT.md).

## What we are building

An assistant that answers "will this part fit?" from the shop's own data, on each visitor's own AI account. The shop pays for no AI usage and holds no AI key.

## What the visitor sees

- A question box on the home page and a chat on the parts and workshop pages, in the shop's colours and languages
- The shop's own fit result, price and stock under each answer
- A card to approve before anything is booked, and a passkey before anything is ordered

A visitor with no AI account gets 3 free answers in 24 hours (TensorPass documentation, December 2026), then an invitation to sign in or add AI Wallet.

## Stages

Each stage ends with something the shop can try, and the next one starts from it.

1. **Data.** Fit rules, prices and stock, readable by the assistant. Done when the fit check answers a list of real questions correctly without AI.
2. **Answers.** Search and chat on the parts pages. Done when the shop's team has asked its own twenty hardest questions and agreed with the answers.
3. **Actions.** Bookings, orders and refunds with approval. Done when a declined, a repeated and an altered order all buy nothing.
4. **Measurement.** A random group without the assistant. Done when both groups can order and are counted the same way.
5. **Launch.** Security tests, a page check in every language, a session with the team.
6. **Care.** A weekly check for new AI Connect releases, and every test repeated before an update goes live.

## What changes with the platform

| | Custom site | WordPress | Shopify |
|---|---|---|---|
| How it is added | React components or one script | The AI Connect plugin, as a block or shortcode | The AI Connect app, switched on in the theme editor |
| Product data | Tools written for the shop | Published posts, pages and WooCommerce prices and stock, included | The store's catalog, included |
| Fit rules and orders | Tools written for the shop | Tools written for the shop | Tools written for the shop |
| Availability in December 2026 | Released on npm | Not yet in the WordPress directory, installed from a file | Not yet on the Shopify App Store |

## White label

The chat takes the shop's colours, type and wording through its settings, as this demo shows. A wallet under the client's own brand is a separate TensorPass product and is agreed with TensorPass before stage 2.

## What the shop provides

- The fit rules, or the person who knows them
- Access to the site and a test copy of it
- One person who approves refunds, and one who agrees the answers in stage 2
- The languages, with a native speaker to read each one
