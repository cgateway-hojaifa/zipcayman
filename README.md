# Zip Cayman — Payment Page

A hosted payment page for **Zip Cayman Ltd.** Customers enter their billing
details and an amount, are redirected to the Cayman Gateway hosted card form to
enter card data, and are returned to a receipt page. A confirmation email is
sent when the gateway confirms the payment.

Card data never touches this application — it is entered on the gateway's own
hosted form. This app only stores billing details, the amount, and the masked
card number the gateway reports back.

Built with Next.js 15 (App Router), React 19, Bootstrap 5, Sequelize + MySQL.

---

## Payment flow

```
1. Customer fills the form            /
      │                                 POST /api/payments/create-form-url
      ▼
2. Server validates, checks the IP blocklist and hCaptcha,
   writes a `pending` payment row, then calls the gateway's
   three-step API to obtain a hosted form URL
      │
      ▼
3. Browser redirects to the gateway's hosted card form
      │
      ├──► gateway POSTs the result ──► /api/payments/notification
      │      (marks the row success/failed, sends the receipt email)
      │
      ▼
4. Customer returns to               /finalize-payment?transactionId=…
   which polls /api/payments/finalize every 5s until the
   webhook has resolved the payment, then shows the receipt
```

Steps 3 and 4 race: the receipt page polls because the customer may return
before the gateway's webhook arrives.

---

## Features

- **Billing form** — first/last name, email, address, city, zip, country
  (245 countries), amount, currency (KYD / USD), frequency (one-time / monthly).
  Required fields are marked with a red asterisk and validated on blur and on
  submit.
- **Monthly subscriptions** — sends `frequencyindays: 30` to the gateway's
  `subscribe` endpoint instead of `sale`.
- **hCaptcha** — verified server-side before any payment is created.
- **IP blocklist** — requests from IPs in `blocked_ips` are rejected.
- **Password gate** — optional shared-password screen in front of the form.
- **Receipt page** — polls until the payment resolves, then renders a details
  table; falls back to a retry screen on failure.
- **Confirmation email** — HTML receipt rendered from a local template and sent
  via Brevo, with optional CC/BCC.
- **Error logging** — unhandled API errors are written to `error_logs` with the
  message, stack, request URL, and payload.
- **Mobile responsive** — verified from 320 px upward.

---

## Requirements

- Node.js `^18.18`, `^19.8`, or `>=20` (Next.js 15.1 requirement)
- MySQL 5.7+ / 8.x
- A Cayman Gateway account (API key, username, password)
- A Brevo account for transactional email
- An hCaptcha site/secret key pair

---

## Setup

```bash
npm install
cp .env.example .env      # then fill in the values below
npm run dev               # http://localhost:3000
```

The schema is created automatically: `src/helpers/sequelize.js` runs
`sequelize.sync({ alter: true })` on boot. `src/schema/schema.sql` is kept in
sync with the models and can be applied by hand instead if you prefer not to let
the app alter the database.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |

---

## Environment variables

All are required unless marked optional.

### Database

| Variable | Notes |
| --- | --- |
| `DB_HOST` | MySQL host |
| `DB_PORT` | Usually `3306` |
| `DB_DATABASE` | Database name |
| `DB_USER` | |
| `DB_PASSWORD` | |

### Gateway

| Variable | Notes |
| --- | --- |
| `GATEWAY_API_URL` | Base URL; `/three-step` is appended |
| `GATEWAY_API_KEY` | Sent as `api-key` in the payload |
| `GATEWAY_USERNAME` | HTTP Basic auth |
| `GATEWAY_PASSWORD` | HTTP Basic auth |
| `NEXT_PUBLIC_APP_URL` | **Must be publicly reachable.** Used for the gateway return/notification URLs and for the images in the confirmation email |

### Frontend

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_HIDDEN_COUNTRY` | ISO-2 code preselected in the country dropdown (e.g. `KY`) |

### hCaptcha

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` | Widget renders only when set |
| `HCAPTCHA_SECRET_KEY` | Server-side verification. Leave blank to disable captcha entirely |

### Email (Brevo)

| Variable | Notes |
| --- | --- |
| `BREVO_API_KEY` | |
| `BREVO_API_URL` | e.g. `https://api.brevo.com/v3/` — `smtp/email` is appended |
| `MAIL_FROM_NAME` | Sender display name |
| `MAIL_FROM_ADDRESS` | Must be a verified Brevo sender |
| `MAIL_CC_ADDRESS` | Optional. Comma-separated |
| `MAIL_CC_NAME` | Optional. Applied only when `MAIL_CC_ADDRESS` holds a single address — a shared display name across several recipients would be wrong |
| `MAIL_BCC_ADDRESS` | Optional. Comma-separated |

### Password gate

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_PROTECTED_PASSWORD` | `"true"` enables the gate; any other value leaves the form open |
| `NEXT_PUBLIC_PROTECTED_PASSWORD_VALUE` | The shared password |

> The gate is a `NEXT_PUBLIC_` variable, so the password ships to the browser.
> It keeps casual visitors out of the form; it is not a security control, and it
> deliberately does not cover `/finalize-payment` so the gateway can always
> return a paying customer to their receipt.

---

## API routes

### `POST /api/payments/create-form-url`

Called by the form. Rejects blocked IPs and failed captchas with
`"Security Error"`, creates a `pending` payment, and returns the gateway's
hosted form URL.

```jsonc
// request
{
  "firstName": "…", "lastName": "…", "emailAddress": "…",
  "address": "…", "city": "…", "zip": "…", "country": "KY",
  "amount": "75.50", "currency": "KYD",
  "frequency": "oneTime",        // or "monthly"
  "recaptchaToken": "…"
}

// response
{ "success": true, "formURL": "https://…" }
```

### `POST /api/payments/notification`

The gateway's webhook. Looks up the payment by `transaction-id` and marks it
`success` when `result-code` is `00`, otherwise `failed`. On success it sends
the confirmation email.

Always returns `200` once the payment row is updated — email failures are caught
and logged rather than surfaced, because a non-2xx response would make the
gateway retry a payment that was already recorded.

### `GET /api/payments/finalize?transactionId=…`

Polled by the receipt page. Returns the payment's status and billing details, or
`success: false` when the transaction is unknown.

---

## Data model

Three tables, defined in `src/models/` and mirrored in `src/schema/schema.sql`.

**`payments`** — `transaction_id`, name, `email_address`, address, city, `zip`,
`country`, `card_number` (masked, from the gateway), `currency`, `amount`,
`status` (`pending` / `success` / `failed`), `response` (raw webhook JSON), `ip`,
`frequency`, timestamps.

**`error_logs`** — `data` (JSON: message, stack, request URL, payload,
timestamp).

**`blocked_ips`** — `ip`. Add rows manually to block an address; there is no
admin UI.

---

## Confirmation email

Rendered from `src/templates/payment-success.html` by simple `{{placeholder}}`
substitution in the notification route, then sent as Brevo `htmlContent`.

Images are referenced by **absolute URL** built from `NEXT_PUBLIC_APP_URL`.
Brevo's v3 API drops the Content-ID header on attachments, so `cid:` references
never resolve and would render as broken images. If `NEXT_PUBLIC_APP_URL` is not
publicly reachable, the logo and success icon will not load in delivered mail.

The Frequency row is rendered only for monthly payments. When editing the
template, every `{{placeholder}}` must have a matching `.replace()` in
`src/app/api/payments/notification/route.js` — an unmatched one is printed
literally in the customer's inbox.

---

## Project structure

```
src/
├─ app/
│  ├─ (withHomeLayout)/
│  │  ├─ page.js                     payment form
│  │  ├─ finalize-payment/page.js    receipt / retry page
│  │  └─ layout.js
│  ├─ api/payments/
│  │  ├─ create-form-url/route.js    creates payment + gateway session
│  │  ├─ finalize/route.js           status polling
│  │  └─ notification/route.js       gateway webhook + email
│  ├─ protected-password.jsx         password gate
│  ├─ MembershipForm.css             app styles
│  └─ layout.js                      metadata, fonts
├─ components/layouts/home-layout.jsx  header, footer, gate wiring
├─ constant/index.js                 status + frequency enums
├─ data/country.js                   country dropdown options
├─ helpers/sequelize.js              DB connection + sync on boot
├─ lib/                              IP extraction, error logging
├─ models/                           Payment, ErrorLog, BlockedIP
├─ schema/schema.sql                 reference DDL
└─ templates/payment-success.html    confirmation email
```

---

## Branding

Colours are taken from zipcayman.com's own theme and the logo artwork:

| Role | Hex |
| --- | --- |
| Primary / buttons | `#4f7078` |
| Button hover, footer | `#041e2e` |
| Page background | `#bac6c6` |
| Labels | `#415661` |
| Muted text | `#7e8e94` |

Logo assets: `public/zip-logo.png` (header) and `public/zip-logo-email.png`
(email). The email header uses a white band rather than the brand navy — the
logo is mid-tone slate and gold, and loses contrast on a dark fill.

---

## Deployment notes

- `NEXT_PUBLIC_APP_URL` must be the real public URL. The gateway posts its
  webhook there and the confirmation email loads its images from it.
- `NEXT_PUBLIC_*` variables are inlined at build time — changing one requires a
  rebuild, not just a restart.
- `MAIL_FROM_ADDRESS` must be a verified sender in Brevo or mail will be
  rejected or spam-filed.
- `sequelize.sync({ alter: true })` runs on every boot and will alter the live
  schema to match the models. Review model changes before deploying.
- Keep `.env` out of version control; it holds live gateway and Brevo
  credentials.
