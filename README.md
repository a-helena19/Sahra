# سهرة · Spieleabend

Offline party games PWA (Mafia, Impostor, …) for one phone passed around. See `SPEC.md` (Arabic spec) and `DECISIONS.md`.

## Commands

| Command                                 | What                                                                 |
| --------------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                           | Dev server                                                           |
| `npm run validate`                      | Validate word bank & prompts (also runs before every build)          |
| `npm run lint` / `npm run format:check` | ESLint / Prettier                                                    |
| `npm test`                              | Unit + component tests (Vitest)                                      |
| `npm run build`                         | Production build into `dist/`                                        |
| `npm run test:e2e`                      | Playwright WebKit (iPhone SE + Pro Max) against the production build |
| `npm run icons`                         | Regenerate PNG icons from `public/favicon.svg`                       |

## Deploy (GitHub Pages)

1. Create a GitHub repo and push `main`.
2. Repo → Settings → Pages → Source: **GitHub Actions**.
3. Every push to `main` runs validate → lint → tests → build → e2e → deploy.
4. App URL: `https://<username>.github.io/<repo-name>/`.
