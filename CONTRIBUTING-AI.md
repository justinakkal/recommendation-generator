# How I used AI on this

I used a coding agent as the implementer. I owned the product story, IO policy, data design, and what “done” meant; the agent wrote most of the application code, tests, and first drafts of docs. I reviewed diffs and steered before anything architectural landed. Everything under [`data/seed/`](data/seed/) is fictional.

**Runtime design (data flow, where the LLM is allowed, failure modes)** is only in [deliverables/architecture.md](deliverables/architecture.md). Locked prototype choices are in [ASSUMPTIONS.md](ASSUMPTIONS.md).

## Directions I gave the agent

- **Campaign-agnostic from the start**, then a refactor to strip demo-only hardcoding (line codes, fixed email packs, default manifests in code paths).
- **Monorepo shape:** shared types in `packages/contracts`; business logic in `apps/recommendation-service` features, not duplicated in the web app or gateway.
- **Prove money math in CI:** golden pacing totals plus `npm run verify` source tie-out before trusting large refactors.
- **Email extract behind a switch:** Bedrock for live demos, replay fixtures so reviewers do not need AWS.

## How I checked the work

- **Automated:** `npm run test:all` (unit tests + verify on the bundled HPO week).
- **Human:** read client emails and the sample IO against [deliverables/RECOMMENDATIONS.md](deliverables/RECOMMENDATIONS.md) and the UI; that review drove pacing projection flags, retargeting cap behavior, and the apply-time approval gate.
- **Before submit:** manual API + browser pass on review/apply/RBAC; screenshots in `deliverables/screenshots/`.

## What I did not delegate to the model

Product and policy calls (who can approve, what blocks apply, what counts as written approval, fictional warehouse quirks). Those stay in my docs and in deterministic code the agent wrote under instruction—not in open-ended model reasoning at runtime.