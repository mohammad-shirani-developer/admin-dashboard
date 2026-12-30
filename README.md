[![CI](https://github.com/mohammad-shirani-developer/admin-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/mohammad-shirani-developer/admin-dashboard/actions/workflows/ci.yml)

# Admin Dashboard

A full-stack admin panel built with Next.js 16 (App Router), Prisma 7 and PostgreSQL — real authentication against a seeded users table, dashboard analytics, and CRUD over orders, customers, products and users.

## Features

- Email + password sign-in: bcrypt-hashed credentials checked against the
  seeded `users` table, then an HS256 JWT (signed with `AUTH_SECRET`) is
  issued as the session cookie
- Edge middleware (`proxy.ts`) re-validates the session cookie on every
  request, and API routes re-check it server-side too
- Dashboard overview with KPI cards, a revenue overview chart and an
  order-status donut (Recharts), plus recent orders sorted by order date
- Orders page with newest/oldest sorting based on the order date, and an
  order-details panel that renders above the table and scrolls into view
- CRUD for orders, customers, products and users through validated forms
  (`react-hook-form` + `zod`)
- Profile page for the signed-in user
- Light/dark theme toggle (follows the OS preference by default); the navbar,
  sidebar, panels and charts restyle for the active theme
- Money formatting that preserves real cents, and human-readable date
  labels throughout
- Seed script with demo products (real thumbnails), orders and users

## Demo Credentials

After seeding, sign in with:

| Email           | Password    |
| --------------- | ----------- |
| `admin@demo.com`| `Admin1234!`|

## Tech Stack

- **Next.js 16** (App Router) and **React 19** with **TypeScript**
- **Prisma 7 + PostgreSQL** via the `@prisma/adapter-pg` driver adapter
- **jose** (HS256 JWT sessions) and **bcryptjs** (password hashing)
- **TanStack Query 5** — data fetching and mutations
- **react-hook-form + zod** — validated forms
- **Recharts** — dashboard charts
- **Tailwind CSS 4** and **lucide-react** icons
- **Vitest** — unit tests
- **GitHub Actions** — CI (lint, tests and build on every push)

## Getting Started

### Prerequisites

- Node.js 20+ (CI runs on Node 24)
- A PostgreSQL database (local or hosted)

### Install and run

```bash
npm ci
```

Create a `.env` file in the project root:

```bash
# PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE"

# Session signing secret — generate one with:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
AUTH_SECRET="your-random-32-byte-secret"
```

Set up the database and start:

```bash
npm run db:generate   # generate the Prisma client
npm run db:migrate    # create the schema
npm run db:seed       # demo products, orders and users
npm run dev           # http://localhost:3000
```

Sign in with the demo credentials above.

## Scripts

| Command              | Description                       |
| -------------------- | --------------------------------- |
| `npm run dev`        | Start the development server      |
| `npm run build`      | Production build                  |
| `npm start`          | Serve the production build        |
| `npm run lint`       | ESLint                            |
| `npm test`           | Run Vitest suites once            |
| `npm run db:generate`| Generate the Prisma client        |
| `npm run db:migrate` | Apply schema migrations           |
| `npm run db:seed`    | Seed demo data                    |
| `npm run db:studio`  | Open Prisma Studio                |

## Environment Variables

| Variable       | Required | Purpose                                     |
| -------------- | -------- | ------------------------------------------- |
| `DATABASE_URL` | yes      | PostgreSQL connection string for Prisma     |
| `AUTH_SECRET`  | yes      | Secret used to sign HS256 session JWTs      |

## Implementation Notes

- The Prisma client is a lazily-initialized singleton with structured
  error handling, so serverless/edge environments don't open a connection
  per request and failures degrade cleanly.
- Session JWTs are signed at sign-in time with `AUTH_SECRET` and re-checked
  at three layers: Edge middleware, page layout, and each API route.
- Login responses are timing-uniform — unknown emails still burn the same
  bcrypt cost as wrong-password attempts.
- Order sorting uses the order date (row ids do not track dates), matching
  the date column shown next to the sort control.
