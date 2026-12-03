import type { CampaignContext } from "../../../reconciliation/warehouse/services/campaign-repository.js";

/**
 * Map free-text channel labels from email extract to an IO line on this campaign.
 * Uses warehouse line metadata only (no campaign-specific line codes in code).
 */
export function resolveLineFromChannels(
  explicit: string | undefined,
  channels: string[],
  ctx: CampaignContext,
  role: "source" | "target",
): string | undefined {
  if (explicit && ctx.lineItems.some((l) => l.ioLineCode === explicit)) {
    return explicit;
  }
  if (channels.length >= 2) {
    const idx = role === "source" ? 0 : channels.length - 1;
    const fromOrdered = lineFromChannelLabel(channels[idx] ?? "", ctx);
    if (fromOrdered) return fromOrdered;
  }
  for (const ch of channels) {
    const fromHint = lineFromChannelLabel(ch, ctx);
    if (fromHint) return fromHint;
  }
  return explicit;
}

function lineFromChannelLabel(
  label: string,
  ctx: CampaignContext,
): string | undefined {
  const lower = label.toLowerCase().trim();
  if (!lower) return undefined;

  for (const li of ctx.lineItems) {
    if (lower === li.ioLineCode.toLowerCase()) {
      return li.ioLineCode;
    }
  }

  let best: { code: string; score: number } | undefined;

  for (const li of ctx.lineItems) {
    const score = Math.max(
      scoreLabelAgainstField(lower, li.channel),
      scoreLabelAgainstField(lower, li.placementName),
      scoreLabelAgainstField(lower, li.platform),
    );
    if (score > 0 && (!best || score > best.score)) {
      best = { code: li.ioLineCode, score };
    }
  }

  if (!best || best.score < 6) {
    const words = lower.split(/[\s,/]+/).filter((w) => w.length > 2);
    if (words.length >= 2) {
      for (const li of ctx.lineItems) {
        const placement = li.placementName.toLowerCase();
        const hits = words.filter((w) => placement.includes(w)).length;
        if (hits >= 2) {
          const score = 4 + hits;
          if (!best || score > best.score) {
            best = { code: li.ioLineCode, score };
          }
        }
      }
    }
  }

  return best?.code;
}

function scoreLabelAgainstField(label: string, field: string): number {
  const f = field.toLowerCase().trim();
  if (!f) return 0;
  if (label === f) return 10;
  if (label.includes(f) && f.length >= 3) return 7;
  if (f.includes(label) && label.length >= 3) return 6;
  return 0;
}