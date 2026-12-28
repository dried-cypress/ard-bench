# ard-bench

Browser-based electronics simulator with a breadboard, schematic view and Learning Academy.
Built with Next.js, TypeScript and MongoDB.

Based on FluxBench by whitelex (https://github.com/whitelex/fluxbench | https://www.fluxbench.org).

## Run it

Copy `.env.example` to `.env.local`, set `MONGODB_URI` and `AUTH_SECRET`, then run `npm install` and `npm run dev`.

## Accounts and admin

Sign-up stores a name, email and scrypt password hash in MongoDB. Email addresses are not verified.
To make an admin, sign up, run `node --env-file=.env.local scripts/make-admin.mjs you@example.com`, then reload and click Admin in the header.
