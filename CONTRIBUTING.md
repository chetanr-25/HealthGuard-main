# Contributing to HealthGuard AI

Thank you for contributing to **HealthGuard AI**! We welcome first-time and experienced open-source contributors alike.

## 1. Welcome & WOCS Context

This project participates in **[Winter of Code Social (WOCS)](https://woc.codesocial.tech)**:

- **Coding period**: **November 1, 2026 – January 31, 2027**
- **Scoring**: Only **merged PRs** reviewed by a human maintainer earn points.
- **Difficulty labels**:
  - `beginner` (docs, typos, `good first issue`) = **2 pts**
  - `intermediate` (bug fixes, tests, small features) = **5 pts**
  - `advanced` (major features, refactors, architecture) = **11 pts**
- **Code of Conduct**: All participants follow the [WOCS Code of Conduct](https://woc.codesocial.tech/code-of-conduct) and our [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- **Spam / conduct reports**: Email [codesocialcommunity@gmail.com](mailto:codesocialcommunity@gmail.com).

## 2. Ways to Contribute

- **Code**: Fix bugs in hooks or UI components, build features, improve TypeScript safety, or refactor architecture.
- **Docs**: Improve `README.md`, fix outdated setup guides (`AI_CHATBOT_SETUP.md`, `SUPABASE_SETUP.md`, `AUTHENTICATION_SETUP.md`, `FIX_CONSOLE_ERRORS.md`), and keep comments accurate.
- **Design / UI / Accessibility**: Improve responsive layouts, contrast, keyboard navigation, and `aria-*` attributes.
- **Tests**: Help set up a test runner and write unit tests for pure logic (such as `lib/safetyGuardrails.ts` and `lib/medicationAnalytics.ts`).
- **Bug reports**: Open clear, reproducible issues using the bug report template.
- **Safety review of chatbot content**: Audit `lib/chatAgent.ts` and `lib/safetyGuardrails.ts` against reputable medical sources (WHO, ACOG, NHS).

## 3. Before You Start

1. Read [`README.md`](README.md) (including the [Medical Disclaimer](README.md#medical-disclaimer)).
2. Set up the project locally using the steps below.
3. Run `npm test` and confirm `npm run build` passes on your machine before making changes.

> **Tooling note:** `npm test` runs the unit tests with Vitest. While `package.json` defines `"lint": "eslint ."`, `eslint` and an ESLint config are not yet installed in `devDependencies`. The Next.js build ignores TypeScript errors (`next.config.mjs` sets `ignoreBuildErrors: true`), so you may also run `npx tsc --noEmit` to inspect TypeScript issues.

## 4. Local Setup

Contributors must create and use **their own free-tier accounts and keys**. Never ask for or commit production credentials.

1. Fork this repository on GitHub and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/HealthGuard-main.git
   cd HealthGuard-main
   ```
2. Install dependencies (`.npmrc` already sets `legacy-peer-deps=true`):
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in your own keys:
   ```bash
   cp .env.example .env.local
   ```
   - **Clerk**: Create a free app at [clerk.com](https://clerk.com) for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
   - **Supabase**: Create a free project at [supabase.com](https://supabase.com) for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - **Google Gemini**: Create a free API key at [aistudio.google.com](https://aistudio.google.com) for `GEMINI_API_KEY` (used by `lib/chatAgent.ts`, `lib/aiAgent.ts`, and `lib/smartReminderAgent.ts`).
   - **OpenAI (optional)**: Add `OPENAI_API_KEY` only if testing `POST /api/test-simple`.
4. Run [`database/schema.sql`](database/schema.sql) in your Supabase **SQL Editor** to create tables, indexes, RLS policies, and realtime publications.
5. Start the dev server:
   ```bash
   npm run dev
   ```
6. **Never commit `.env.local` or any secrets.** Check `git status` and `git diff` before pushing.

## 5. Finding & Claiming an Issue

- Browse open issues labeled `wocs`, `good first issue`, `beginner`, `intermediate`, or `advanced`.
- Issues are **open to all participants** — no reserving issues for specific people.
- **How to request assignment**: Comment on the issue with a short explanation of how you plan to approach it, and **wait for a maintainer to assign you** before starting work.
- Limit yourself to **1–2 assigned issues at a time**.
- If you can no longer finish an issue, please comment promptly so a maintainer can unassign and reopen it for others.
- Assignments may be reassigned after about **7 days of inactivity** without an update. <!-- TODO: confirm inactivity window (default: 7 days) -->

## 6. Git Workflow

Never work directly on `main`. Always use a dedicated branch per issue.

```bash
# Add upstream remote (once)
git remote add upstream https://github.com/chetanr-25/HealthGuard-main.git

# Sync your local main branch
git checkout main
git pull upstream main

# Create a branch named after the issue type and number
git checkout -b fix/123-chat-toast
```

- **Branch naming**: `feat/<issue>-short-desc`, `fix/<issue>-short-desc`, `docs/<issue>-short-desc`, `refactor/<issue>-short-desc`.
- **Commits**: Keep commits small and focused using Conventional Commits style:
  - `feat: add toast feedback on chat copy`
  - `fix: use pregnancyWeek property in useChat hook`
  - `docs: update GEMINI_API_KEY in AI_CHATBOT_SETUP.md`
- **Push and open a PR**:
  ```bash
  git push origin fix/123-chat-toast
  ```
  Then open a pull request against `main` on GitHub using the PR template.

## 7. Code Style & Conventions

Derived from the repository's existing configuration (`tsconfig.json`, `components.json`, `app/globals.css`):

- **TypeScript**: `strict: true` is enabled in `tsconfig.json`. Prefer explicit types and reuse Supabase types (`Tables<'...'>`, `Inserts<'...'>`, `Updates<'...'>`) from `lib/supabase.ts`.
- **Imports**: Use the `@/*` path alias (mapped to the repo root in `tsconfig.json`).
- **Styling & UI**: Use Tailwind CSS v4 (CSS variables in `app/globals.css`) and shadcn/ui (`new-york` style, Lucide icons) components in `components/ui/`.
- **Hooks**: Place custom React hooks in `lib/hooks/` (e.g., `useVitalSigns.ts`, `useMedications.ts`).
- **Components**: Keep components focused and small, organized by route/domain inside `components/<feature>/`.
- **Formatting & lint**: Match surrounding file style (quotes, spacing, imports). Do not make unrelated formatting edits across untouched files.

## 8. Pull Request Checklist

Before requesting review, verify that your PR includes:

- [ ] Linked issue (`Closes #123`)
- [ ] Clear description of **what** changed, **why**, and **how** you tested it
- [ ] Screenshots or screen recordings for any UI change (before & after when helpful)
- [ ] `npm run build` passes locally
- [ ] No unrelated changes or stray files
- [ ] Documentation updated if behavior or env vars changed
- [ ] No secrets, API keys, `.env.local`, or real patient data
- [ ] AI assistance disclosed (yes/no and how) — and you can explain every line you submit

## 9. Review Process

- A **human maintainer reviews every PR**. There is **no auto-merge** on scored WOCS PRs.
- Maintainers aim to respond within a few business days. <!-- TODO: confirm typical maintainer response time --> Please do **not** ping repeatedly.
- If changes are requested, push follow-up commits to the same branch and reply to review comments.
- If your PR has merge conflicts, sync with `upstream/main` and resolve them locally before pushing.

## 10. AI-Assisted Contribution Policy

Per WOCS rules:

- AI coding tools are **allowed**, **provided you understand, test, and can explain every line** of your change.
- Mention any **significant AI assistance** in the PR template field.
- Bulk, auto-generated, copy-pasted, or low-effort PRs (e.g., unverified AI rewrites or spammy doc churn) will be **closed without review**.

## 11. Health-App-Specific Rules

Because HealthGuard AI deals with pregnancy and maternal health, extra care is required:

1. **No real patient data**: Never commit real or realistic patient records, names, phone numbers, or medical documents. Use obviously fake sample data only.
2. **Evidence-backed chatbot & safety changes**: Any change to chatbot knowledge, safety keywords, risk levels, or emergency guidance (`lib/chatAgent.ts`, `lib/safetyGuardrails.ts`) **must cite a reputable medical source** (e.g., WHO, ACOG, NHS) in the PR description and will receive extra scrutiny. **Never weaken emergency detection.**
3. **No medical claims or dosage advice**: Do not add diagnostic claims, treatment promises, or personalized medication dosage advice to the UI or chatbot.
4. **Security impact for auth & DB changes**: Changes to auth, `middleware.ts`, RLS policies, or `database/schema.sql` must clearly explain their security impact in the PR description.
5. **Private security reporting**: Report vulnerabilities privately per [`SECURITY.md`](SECURITY.md) — never in public issues or PRs.

## 12. Communication

- **GitHub Issues & PRs**: Use GitHub for task discussion, assignment requests, implementation questions, and code review.
- **WOCS Discord**: Use the [WOCS Discord](https://discord.gg/MSTNyRSPYW) for general questions, introductions, and community help.

## 13. Recognition

All merged, human-reviewed PRs count toward the **[Winter of Code Social leaderboard](https://woc.codesocial.tech)** and participant certificates/recognition as outlined on the WOCS portal. <!-- TODO: add direct link to WOCS certificate info page if available -->
