import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCampaigns } from "../../../common/api/client";
import type { CampaignListItem } from "../../../common/api/types";
import { AsyncState } from "../../../common/components/AsyncState";
import { useAmEmail } from "../../../common/context/AmEmailContext";
import { ingestionBadge } from "../../../common/lib/format";

export function SelectCampaignPage() {
  const { amEmail } = useAmEmail();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [campaigns, setCampaigns] = useState<CampaignListItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchCampaigns(amEmail || undefined)
      .then((res) => {
        if (!cancelled) {
          setCampaigns(res.campaigns ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [amEmail]);

  return (
    <>
      <h1 className="doc-title">Select campaign</h1>
      <p className="lede">
        Choose a booked campaign to reconcile platform delivery against the
        insertion order and review draft budget moves.
      </p>
      <AsyncState
        loading={loading}
        error={error}
        empty={!loading && !error && campaigns.length === 0}
        emptyMessage="No campaigns returned for this AM filter."
      >
        <div className="stack">
          {campaigns.map((c) => {
            const badge = ingestionBadge(c.ingestionStatus);
            return (
              <Link
                key={c.campaignCode}
                to={`/campaigns/${encodeURIComponent(c.campaignCode)}`}
                className="card card--link"
              >
                <div className="card__row">
                  <strong>{c.campaignName}</strong>
                  <span className={badge.className}>{badge.label}</span>
                </div>
                <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                  {c.campaignCode} · IO {c.ioNumber}
                  {c.weekEnding ? ` · week ending ${c.weekEnding}` : ""}
                </p>
              </Link>
            );
          })}
        </div>
      </AsyncState>
    </>
  );
}