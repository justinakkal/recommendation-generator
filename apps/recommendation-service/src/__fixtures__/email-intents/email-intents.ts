import {
  EmailIntentType,
  type EmailIntentCandidate,
} from "@recommendation-generator/contracts";

/** Replay-style fixtures for pack emails (agent output shape). */
export const EMAIL_01_DANA_REALLOC: EmailIntentCandidate = {
  emailId: "01_2026-11-12",
  intentType: EmailIntentType.reallocation,
  sourceLine: "L06",
  targetLine: "L01",
  amounts: [{ amount: 20_000, currency: "USD", rawText: "$20,000" }],
  channels: ["Audio", "CTV"],
  evidenceSpans: ["move $20,000 out of Audio and into CTV"],
  confidence: 0.95,
  summary: "Dana: move $20k Audio → CTV before Black Friday; written approval.",
  availabilityStatements: [],
  senderEmail: "dana.whitfield@harborandpine.com",
  senderName: "Dana Whitfield",
  sentDate: "2026-11-12",
  toEmails: ["sam.okafor@miqdigital.com"],
  ccEmails: ["priya.raman@lanterncollective.com"],
  subject: "Holiday 26 - moving budget into CTV",
};

export const EMAIL_02_JORDAN_REALLOC: EmailIntentCandidate = {
  emailId: "02_2026-11-18",
  intentType: EmailIntentType.reallocation,
  sourceLine: "L03",
  targetLine: "L04",
  amounts: [{ amount: 15_000, currency: "USD", rawText: "$15K" }],
  channels: ["display prospecting", "retargeting"],
  evidenceSpans: ["add $15K to retargeting", "pull from display prospecting"],
  confidence: 0.9,
  summary: "Jordan: $15k L03 → L04 retargeting.",
  availabilityStatements: [],
  senderEmail: "jordan.lee@lanterncollective.com",
  senderName: "Jordan Lee",
  sentDate: "2026-11-18",
  toEmails: ["sam.okafor@miqdigital.com"],
  ccEmails: [],
  subject: "RE: H&P weekly - retargeting",
};

export const EMAIL_03_DANA_AMENDMENT: EmailIntentCandidate = {
  emailId: "03_2026-11-20",
  intentType: EmailIntentType.amendment,
  sourceLine: "L01",
  targetLine: "L01",
  amounts: [],
  channels: ["CTV"],
  evidenceSpans: ["extend the CTV line through January 3"],
  confidence: 0.92,
  summary: "Dana: extend CTV flight to Jan 3, same budget.",
  availabilityStatements: [
    {
      contact: "Dana Whitfield",
      statement: "I'm out next week",
      evidenceSpan: "out next week",
    },
  ],
  senderEmail: "dana.whitfield@harborandpine.com",
  senderName: "Dana Whitfield",
  sentDate: "2026-11-20",
  toEmails: ["sam.okafor@miqdigital.com"],
  ccEmails: [],
  subject: "Quick one on CTV timing",
};

export const PACK_EMAIL_INTENTS: EmailIntentCandidate[] = [
  EMAIL_01_DANA_REALLOC,
  EMAIL_02_JORDAN_REALLOC,
  EMAIL_03_DANA_AMENDMENT,
];