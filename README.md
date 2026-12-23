# Spoke & Pawl

A bike parts shop that answers one question before it sells anything: **will this part fit my bike?** Riders fill in a drawing of their bike, or ask an assistant that runs on their own AI account. The assistant is built with [AI Connect](https://github.com/tensorpass/aiconnect). The shop's own fit check decides the answer, with or without AI.

Live demo: [fit.harisankar.online](https://fit.harisankar.online/?preview=assistant). This link always shows the assistant. One visitor in five to the plain address does not get it, which is how its effect is measured. The shop is fictional. Nothing is sold or shipped.

![The home page: a bike drawing filled in with 11 speeds, a road freehub, 622 mm rims and 40 mm tyres](docs/images/home.png)

## What a rider can do

- Check every part in the shop against their bike. When a measurement is missing, the shop answers "unknown" and names the one to take next.
- Ask in their own words, send a photo or dictate. The shop's fit result shows under the assistant's answer.
- Order with a passkey, book a workshop hour, and see or cancel both without the assistant.
- Read the shop in English, French, Hebrew, Arabic or Chinese.

| The assistant asks before it acts | It docks beside the calendar |
|---|---|
| ![An approval card with the 12-speed chain, the quantity and the total of 78 euros](docs/images/approval.png) | ![The workshop calendar with the assistant open beside it](docs/images/workshop.png) |

| Hebrew, right to left | A partner's site without React |
|---|---|
| ![The home page in Hebrew](docs/images/hebrew.png) | ![A cycling club's page with the shop's assistant](docs/images/club.png) |

## How it works

![The browser asks the rider's own AI. The AI's requests reach the shop's server, where the fit and approval rules decide](docs/images/architecture.png)

Three decisions shape the code:

1. **The model talks, the shop decides.** Fit, price, stock and permission are worked out on the server. The model never states them on its own authority.
2. **An order needs proof.** The rider's passkey signs one exact part and quantity. The server checks that signature again, and uses it once.
3. **The effect is measured fairly.** Two groups are drawn at random, and anyone who used the preview link is left out. The [results page](https://fit.harisankar.online/results) compares orders and bookings once, on the first 2,000 visitors followed for 7 days.

## AI Connect features and where they are used

| Feature | Where |
|---|---|
| Inline chat, photo upload, dictation | Home page, ask page and each part's page |
| Full page chat | Ask page |
| Side panel | Workshop and account pages |
| Search | Parts list, when a search finds nothing |
| Popup | Parts list and results page |
| MCP tools | Eight on the shop's address, two public ones for search, free answers and partner sites |
| Approval, passkey, second person | Bookings, orders, refunds |
| Approval details | The card shows the part, price and time from the shop's records |
| Guards | Every chat, with a narrower policy where it only reads |
| Free answers | Every rider without an AI account connected, on the two public tools alone |
| Existing AI SDKs | The OpenAI SDK rewrites a repair note on the rider's own AI |
| Web Components | The club page |
| Discovery | A server card and an AI catalog, so AI apps can find the shop |

## Run it

Node.js 24 or later. It starts on a local database and needs no account.

    npm ci
    cp .env.example .env.local
    npm run dev

Open http://localhost:4610. For your own domain, create a free site key with npx @tensorpass/aiconnect site-key your-domain.com and put it in .env.local.

For production, set every value listed in .env.example, then:

    npm run setup-db
    npm run build
    npm start

The live demo runs on Vercel and Neon Postgres, both in Frankfurt.

## Check it

    npm run check

This runs the type check, the tests, the same tests of simultaneous buyers on a real Postgres in Docker, and four journeys in Chrome. It also opens every page in five languages at desktop and phone size and fails on clipped text, weak contrast, small buttons or any console warning. The journeys use a stand-in for the AI model, so they prove the shop's side and not a model's judgement.

Results on 23 December 2026: every check passed. AI Connect's own attack tests passed 89 of 89 on the chat and 46 of 46 on each of the two server addresses. With 200 simultaneous buyers and 20 chains in stock, exactly 20 were sold.

## What a site owner should watch for

- **Everything the chat is told is public.** It runs in the visitor's browser, so instructions hold public facts only.
- **An approval card is not a permission.** A plain approval sends the server no proof. Only a passkey or a second person does, so the server must check anything that costs money.
- **Hiding a tool does not block it.** The visible tools setting changes what the chat shows. A place that should only read needs an address that only offers reading.
- **Turn free answers off once a customer signs in.** They go to free models whose providers may train on them.
- **Read results once.** Fix the number of visitors before launch. A comparison checked every day finds a winner by chance.

Each fault met while building is listed with the test that now catches it in [the lessons](docs/LESSONS.md).

## For a client project

- [Website audit](docs/AUDIT.md): what the shop's visitors need, and where AI helps
- [Project scope](docs/SCOPE.md): the work, on a custom site, WordPress or Shopify
- [Partner guide](docs/PARTNER_GUIDE.md): how an agency adds and runs the assistant
- [Case study template](docs/CASE_STUDY.md): filled from the results page
