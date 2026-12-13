# Ten Percent

A Hollywood talent-agency game. Sign real actors, book them into films and series that do not exist yet, and take your ten percent.

Actor and director data comes from TMDB. Every film, series, studio and rival agency is invented.

## Run it locally

```bash
cp .env.example .env && cp .env.example .env.local   # Prisma reads .env, Next.js reads .env.local
docker compose up -d
npm install
npx prisma db push
npm run seed      # fills the actor catalog from TMDB; resumes if it stops
npm run dev
```

| Variable | What it is for |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Holds the actor and director list only. Saves live in each player's browser. |
| `TMDB_READ_TOKEN` | TMDB v4 read token. Server side only. |
| `ADMIN_SECRET` | Protects `/admin` and the seed API. |

## Checks

```bash
npm test            # engine and save tests
npm run typecheck
npm run lint
npm run simulate    # plays five years against your catalog
```

## Who is a star

`engine/marquee.ts` holds three plain lists: icons, stars and well-known names. They set the tier an actor starts in, because TMDB popularity only measures this week's traffic. Edit the lists to change the game.

Icons will only sign with an agency of reputation 40 or more, and stars with 22 or more.

`npm run stars` adds any listed name the catalog does not have yet. The Netlify build does this too when `TMDB_READ_TOKEN` is set.

Changes to the lists affect new games. Clients already in a save keep their numbers.

## Where things are

| Folder | Contents |
| --- | --- |
| `engine/` | The game rules. Plain TypeScript, no database or React. |
| `app/(office)/` | The screens, grouped into Desk, Clients, Talent, Deals and Agency (`components/nav.tsx`). |
| `lib/` | Saving, catalog loading, server actions. |
| `prisma/` | Schema and the bundled actor catalog. |
| `scripts/` | Seeding, top-up, simulation, build-time database setup. |

Design decisions are recorded in [DECISIONS.md](DECISIONS.md), releases in [CHANGELOG.md](CHANGELOG.md).

## Deploy (Netlify)

**Set `DATABASE_URL` in Netlify.** Without it the build creates a temporary database that is deleted after 24 hours unless claimed, and the actor list goes with it. Player saves are not in the database: since v9.0 they live in the browser (IndexedDB).

The build runs `scripts/provision-db.mjs`, which updates the database schema and loads the bundled catalog if the database is empty.

On other hosts: set the three variables, then run `npx prisma db push`, `npm run build` and `npm start`.
