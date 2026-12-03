import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createWeeklyRun, fetchCampaigns } from "../../../common/api/client";
import type { CampaignListItem } from "../../../common/api/types";
import { AsyncState } from "../../../common/components/AsyncState";
import { useAmEmail } from "../../../common/context/AmEmailContext";
import { ingestionBadge } from "../../../common/lib/format";

const DEFAULT_WEEK = "2026-11-22";

export function CampaignHomePage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { amEmail } = useAmEmail();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [campaign, setCampaign] = useState<CampaignListItem | null>(null);
  const [weekEnding, setWeekEnding] = useState(DEFAULT_WEEK);
  const [runBusy, setRunBusy] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const loadCampaign = useCallback(() => {
    if (!code) {
      return;
    }
    setLoading(true);
    setError(null);
    fetchCampaigns(amEmail || undefined)
      .then((res) => {
        const match = (res.campaigns ?? []).find((c) => c.campaignCode === code);
        if (!match) {
          throw new Error(`Campaign ${code} not found.`);
        }
        setCampaign(match);
        if (match.weekEnding) {
          setWeekEnding(match.weekEnding);
        }
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, [amEmail, code]);

  useEffect(() => {
    loadCampaign();
  }, [loadCampaign]);

  async function handleRun() {
    if (!code || !campaign) {
      return;
    }
    setRunBusy(true);
    setRunError(null);
    try {
      const res = await createWeeklyRun(
        code,
        { weekEnding },
        amEmail || undefined,
      );
      navigate(
        `/campaigns/${encodeURIComponent(code)}/run/${encodeURIComponent(res.runId)}`,
      );
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunBusy(false);
    }
  }

  const badge = ingestionBadge(campaign?.ingestionStatus);
  const canRun = campaign?.ingestionStatus === "ready";

  return (
    <>
      <p className="muted">
        <Link to="/">← All campaigns</Link>
      </p>
      <AsyncState loading={loading} error={error}>
        {campaign ? (
          <>
            <h1 className="doc-title">{campaign.campaignName}</h1>
            <dl className="doc-meta">
              <div>
                <dt>Campaign code</dt>
                <dd>{campaign.campaignCode}</dd>
              </div>
              <div>
                <dt>Insertion order</dt>
                <dd className="doc-meta__mono">{campaign.ioNumber}</dd>
              </div>
              {campaign.weekEnding ? (
                <div>
                  <dt>Latest week on file</dt>
                  <dd>{campaign.weekEnding}</dd>
                </div>
              ) : null}
            </dl>
            <p>
              <span className={badge.className}>{badge.label}</span>
            </p>
            {campaign.ingestionStatus === "missing_inputs" ? (
              <div className="card" style={{ marginTop: "1rem" }}>
                <strong>Missing weekly files</strong>
                <p className="muted">
                  Upload Trade Desk, Meta, and Audio exports for this week
                  before running reconciliation.
                </p>
              </div>
            ) : null}

            <div className="toolbar">
              <label>
                Week ending
                <input
                  type="date"
                  value={weekEnding}
                  onChange={(e) => setWeekEnding(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="button button--primary"
                disabled={runBusy || !canRun}
                onClick={() => void handleRun()}
              >
                {runBusy ? "Starting…" : "Run weekly check"}
              </button>
            </div>
            {!canRun ? (
              <p className="muted">
                Run is disabled until ingestion status is <code>ready</code> (
                current: {campaign.ingestionStatus}).
              </p>
            ) : null}
            {runError ? (
              <p className="flag--error" role="alert">
                {runError}
              </p>
            ) : null}
          </>
        ) : null}
      </AsyncState>
    </>
  );
}