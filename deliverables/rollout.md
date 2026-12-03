# Rollout

## Pilot

One pod, one AM, the HPO holiday campaign plus one sibling, for four Sundays. The AM keeps doing the spreadsheet in parallel for the first two weeks so we have something to compare against.

## The AM's review step

Open Sunday's run, scan the pacing table and its run-rate flags, then go card by card: each shows the request, the IO rule it hits, and whether approval is on file. Approve, edit (policy re-checks) or reject, then apply. Only approved moves with approval on file go to the traders. Nothing spends on its own.

## How I'd measure it

| | Measure | Target after the parallel weeks |
|--|---------|------|
| Accuracy | Tool's line totals and flags vs the AM's own reconciliation | Zero unexplained differences |
| Accuracy | Recommendations the AM edits or rejects, and why | Falling week on week |
| Safety | Moves applied without valid approval | Zero, always |
| Adoption | Weekly runs completed in the tool vs spreadsheet | All of them by week 4 |
| Time | Minutes from opening the run to apply | Under 30, from about 3 hours |

## Shipping changes once people rely on it

- Policy and pacing changes go through tests plus the reconciliation check against a frozen week before release.
- Run new rules in shadow first: show what they *would* have flagged next to the current output for a week.
- Keep the LLM behind a switch, with replay as a fallback. Release on weekdays, never on a Sunday.

## When I'd stop or change course

- Any money moved without valid approval, or any cross-campaign data leak: stop immediately.
- Reconciliation differences the AM can't explain two weeks running: back to parallel running.
- The AM rewrites most recommendations: the drafts aren't helping, so rethink the rules before adding campaigns.
- Time saved doesn't show up after four weeks: find out why before scaling.
- Legal isn't comfortable treating email as written approval: add a formal capture step before going wider.