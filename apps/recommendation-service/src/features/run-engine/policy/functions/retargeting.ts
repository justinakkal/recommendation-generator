import type { IoLineItem } from "@recommendation-generator/contracts";

/**
 * Retargeting cap applies to lines whose placement/channel indicates retargeting
 * (per IO wording), not a hard-coded line code.
 */
export function isRetargetingLine(
  ioLineCode: string,
  lineItems: IoLineItem[],
): boolean {
  const li = lineItems.find((l) => l.ioLineCode === ioLineCode);
  if (!li) return false;
  const label = `${li.placementName} ${li.channel}`.toLowerCase();
  return /retarget/i.test(label);
}