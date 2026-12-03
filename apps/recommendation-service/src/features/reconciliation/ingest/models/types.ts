import type {
  DataQualityFlag,
  DeliveryPlatform,
} from "@recommendation-generator/contracts";

export type { DeliveryPlatform };

export interface DeliveryFact {
  platform: DeliveryPlatform;
  entityName: string;
  entityId?: string;
  spend: number;
  impressions: number;
  asOfDate: string;
  rawSource: string;
}

export interface IngestResult {
  facts: DeliveryFact[];
  flags: DataQualityFlag[];
  sourceAsOfDate: string;
}

export interface ParsedEmail {
  id: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  sentDate: string;
  subject: string;
  body: string;
  filePath: string;
}

export interface PlatformIngestor {
  ingest(filePath: string, asOfDate: string): IngestResult;
}