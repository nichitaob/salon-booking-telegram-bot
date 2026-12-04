# Salon booking bot

Telegram bot that lets clients book a visit at a beauty salon without calling, plus a small web panel
for the salon to see the day and manage it.

**Live demo:** [nichitaob.github.io/salon-booking-telegram-bot](https://nichitaob.github.io/salon-booking-telegram-bot/) (the bot and the salon panel run in your browser with sample data: book a visit in the chat and watch it appear in the schedule).

The bookings in the screenshot are sample data (`npm run seed`).

![Admin panel, one day](docs/admin-day-en.png)

## What the client gets

- Book in a few taps: service → master (or "whoever is free") → day → time → confirm.
  Only real free times are offered: working hours, existing visits, breaks and service length are
  all taken into account, and nothing can be booked less than an hour ahead.
- Phone number is asked once, with Telegram's "share contact" button, so nobody types it wrong.
- Reminders the day before and two hours before.
- "My bookings" with cancellation up to 3 hours before the visit (after that the bot gives the phone number).
- Prices and contacts. English, Romanian and Russian, picked from the Telegram language, `/lang` to switch.

## What the salon gets

- New bookings and cancellations land in the admin chat right away.
- A day view per master: visits, breaks, days off, the client's phone, and buttons for "came",
  "didn't come" and "cancel" (the client is told if the salon cancels).
- Block time for a break, a course or a day off; those hours disappear from the bot.
- Visits, estimated revenue, cancellations and no-shows for the last 7 days.
- The panel is in English or Romanian (switch in the top bar).

Two clients pressing the same time at the same moment can't both get it: the check and the insert run in
one write transaction, and the second one is offered the remaining times.

## Run it

Node 24 or newer (it runs the TypeScript directly, no build step).

```
npm install
cp .env.example .env      # bot token, admin chat, panel password
npm start
```

Without `BOT_TOKEN` only the panel starts, which is handy for a look around:

```
npm run seed              # a fortnight of sample bookings
npm start                 # http://localhost:3000
```

Services, masters, hours and booking rules are in `src/salon.ts`.

```
npm test                  # slot maths, double booking, reminders, DST
npm run typecheck
```

## Stack

grammY for the bot, Hono for the panel (server-rendered, no frontend build), SQLite through Node's built-in
`node:sqlite`. One process, one file of data; runs fine on the smallest VPS with systemd or pm2.
