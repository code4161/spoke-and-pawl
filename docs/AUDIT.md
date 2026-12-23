# Website audit: Spoke & Pawl

For the shop's owner. Spoke & Pawl is fictional, so this audits the version without the assistant, which one visitor in five still sees. The same five questions work for any shop.

## Summary

The shop sells parts that fit some bikes and not others. **The visitor's main question is whether a part fits, and a product page alone cannot answer it.** An assistant is worth adding here because the answer depends on facts only the rider has, and those are easier to describe or photograph than to look up.

## 1. What does a visitor come to do?

| Task | Without AI today | Where they get stuck |
|---|---|---|
| Find a part that fits | Fills in six measurements | Does not know the trade's name for a part, such as the freehub |
| Buy it | Orders with a passkey | Nothing found |
| Get a repair | Picks a day and an hour | Describes the fault in one short line |
| Ask for a refund | Asks from the account page | Waits for the manager |

## 2. Where does AI help, in order of value?

1. **Fit questions.** The rider describes the bike or sends a photo. The assistant names the measurement that matters and asks the shop's own fit check.
2. **Search in plain words.** "My chain skips" finds nothing in a parts list.
3. **Repair notes.** The rider's rough words become a clear note for the mechanic.

Orders, bookings and refunds already work well as forms. The assistant may start them, but it adds convenience and no new ability.

## 3. What may the assistant see and do?

| Information or action | Who may use it | Safeguard |
|---|---|---|
| Parts, prices, fit | Everyone | Read only |
| Own orders and repairs | The signed in customer | Closed to free AI models, which reach only parts and fit |
| Book or cancel a repair | The signed in customer | Approval card |
| Order | The signed in customer | Passkey for that exact order |
| Refund | The workshop manager | The customer asks, a second person decides |

## 4. What does it do to the site?

Measured on 23 December 2026 in Chrome at phone size, with a slowed connection and processor, middle of three visits. The server ran on the same machine, so a real visit adds network time.

| Page | Scripts sent | Main content shown |
|---|---|---|
| Home page, with or without the assistant | 274 KB | 0.8 s |
| Partner page without the assistant | 0 KB | 0.2 s |
| Partner page with the assistant | 298 KB | 0.2 s |

The assistant did not delay the main content or move the page. **The shop sends the assistant's code to every visitor, including those who never see it.** The comparison on the results page therefore cannot show what that weight costs. Loading it on demand is the first improvement to make.

## 5. How will we know it worked?

One number: the share of visitors who order or book. One visitor in five sees no assistant, chosen at random. The two groups are compared once, on the first 2,000 visitors, each followed for 7 days. Conversations are not stored.

## Recommendation

Start with fit questions and search on the parts pages. Add ordering through the assistant after the shop's team has read the security notes in the README and tried a refund end to end.
