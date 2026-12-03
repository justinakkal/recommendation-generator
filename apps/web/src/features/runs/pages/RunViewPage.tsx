import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { applyApprovedRun, fetchRun } from "../../../common/api/client";
import type { RunDetailResponse } from "../../../common/api/types";
import { AsyncState } from "../../../common/components/AsyncState";
import { RecommendationCard } from "../components/RecommendationCard";
import { useAmEmail } from "../../../common/context/AmEmailContext";
import {
  formatMoney,
  formatPercent,
  pacingLabel,
} from "../../../common/lib/format";

export function RunViewPage() {
  const { code, runId } = useParams<{ code: string; runId: string }>();
  const { amEmail } = useAmEmail();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [run, setRun] = useState<RunDetailResponse | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!runId) {
      return;
    }
    setLoading(true);
    setError(null);
    fetchRun(runId, amEmail || undefined)
      .then(setRun)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [amEmail, runId]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function handleApply() {
    if (!runId) {
      return;
    }
    setApplyBusy(true);
    setApplyError(null);
    setApplyMessage(null);
    try {
      const res = await applyApprovedRun(runId, amEmail || undefined);
      if (res.ok) {
        setApplyMessage(
          `Applied ${res.auditEvents?.length ?? 0} change(s).`,
        );
      } else {
        const detail = res.errors?.map((e) => e.message).join(" ") ?? "";
        setApplyError(detail || "Apply did not succeed.");
      }
      reload();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Apply failed");
    } finally {
      setApplyBusy(false);
    }
  }

  const approvedCount =
    run?.recommendations.filter((r) => r.status === "approved").length ?? 0;
  const editedCount =
    run?.recommendations.filter((r) => r.status === "edited").length ?? 0;
  const applyEligibleCount = approvedCount + editedCount;

  return (
    <>
      <p className="muted">
        <Link to={code ? `/campaigns/${encodeURIComponent(code)}` : "/"}>
          ← Campaign home
        </Link>
      </p>
      <h1 className="doc-title">Weekly run</h1>
      {run ? (
        <dl className="doc-meta">
          <div>
            <dt>Campaign</dt>
            <dd>{run.campaignCode}</dd>
          </div>
          <div>
            <dt>Week ending</dt>
            <dd>{run.asOfDate}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{run.status.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt>Run reference</dt>
            <dd className="doc-meta__mono">{run.runId}</dd>
          </div>
        </dl>
      ) : null}

      <AsyncState loading={loading} error={error}>
        {run ? (
          <>
            {run.runFlags && run.runFlags.length > 0 ? (
              <ul className="stack" style={{ marginBottom: "1rem" }}>
                {run.runFlags.map((flag) => (
                  <li
                    key={`${flag.code}-${flag.message}`}
                    className={
                      flag.severity === "error"
                        ? "flag--error"
                        : flag.severity === "warning"
                          ? "flag--warn"
                          : "muted"
                    }
                  >
                    {flag.message}
                  </li>
                ))}
              </ul>
            ) : null}
            <h2 className="doc-section-title">Pacing summary</h2>
            <div className="table-wrap">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Line</th>
                    <th>Channel</th>
                    <th className="num">IO budget</th>
                    <th className="num">Spend</th>
                    <th className="num">Expected</th>
                    <th className="num">Variance</th>
                    <th>Status</th>
                    <th>As-of</th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {run.pacing.map((row) => (
                    <tr key={row.ioLineCode}>
                      <td>{row.ioLineCode}</td>
                      <td>{row.channel}</td>
                      <td className="num">{formatMoney(row.netBudget)}</td>
                      <td className="num">{formatMoney(row.spendToDate)}</td>
                      <td className="num">{formatMoney(row.expectedSpend)}</td>
                      <td className="num">{formatPercent(row.variancePct)}</td>
                      <td>
                        <span
                          className={`badge badge--status-${row.status}`}
                        >
                          {pacingLabel(row.status)}
                        </span>
                      </td>
                      <td>{row.spendAsOfDate}</td>
                      <td>
                        {row.flags.length === 0
                          ? "—"
                          : row.flags.map((f) => f.message).join("; ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 className="doc-section-title">Draft recommendations</h2>
            {run.recommendations.length === 0 ? (
              <p className="muted">No recommendations in this run yet.</p>
            ) : (
              <div className="stack">
                {run.recommendations.map((rec) => (
                  <RecommendationCard
                    key={rec.id}
                    rec={rec}
                    runId={run.runId}
                    amEmail={amEmail}
                    onUpdated={reload}
                  />
                ))}
              </div>
            )}

            <div className="toolbar" style={{ marginTop: "1.5rem" }}>
              <button
                type="button"
                className="button button--primary"
                disabled={applyBusy || applyEligibleCount === 0}
                onClick={() => void handleApply()}
              >
                {applyBusy ? "Applying…" : "Apply approved / edited"}
              </button>
              <span className="muted">
                {approvedCount} status=approved · {editedCount} status=edited
              </span>
            </div>
            {applyMessage ? (
              <p className="muted" role="status">
                {applyMessage}
              </p>
            ) : null}
            {applyError ? (
              <p className="flag--error" role="alert">
                {applyError}
              </p>
            ) : null}
          </>
        ) : null}
      </AsyncState>
    </>
  );
}