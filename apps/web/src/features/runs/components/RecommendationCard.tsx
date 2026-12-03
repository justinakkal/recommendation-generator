import { useState } from "react";
import {
  RecommendationStatus,
  RecommendationType,
  type Recommendation,
} from "@recommendation-generator/contracts";
import { patchRecommendation } from "../../../common/api/client";
import type { RecommendationPatchBody } from "../../../common/api/types";
import {
  approvalSummaryLines,
  recommendationTitle,
} from "../../../common/lib/approvalText";
import { isRecommendationActionTerminal } from "./recommendationCardState";
import { formatMoney } from "../../../common/lib/format";

type Props = {
  rec: Recommendation;
  runId: string;
  amEmail: string;
  onUpdated: () => void;
};

export function RecommendationCard({ rec, runId, amEmail, onUpdated }: Props) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editAmount, setEditAmount] = useState(
    rec.amount !== undefined ? String(rec.amount) : "",
  );
  const [editSource, setEditSource] = useState(rec.sourceLine ?? "");
  const [editTarget, setEditTarget] = useState(rec.targetLine ?? "");

  const cardClass = [
    "card",
    "rec-card",
    rec.status === RecommendationStatus.blocked ||
      rec.type === RecommendationType.blocked
      ? "rec-card--blocked"
      : "",
    rec.status === RecommendationStatus.approved ||
    rec.status === RecommendationStatus.executed
      ? "rec-card--approved"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  async function sendPatch(body: RecommendationPatchBody) {
    setBusy(true);
    setActionError(null);
    try {
      await patchRecommendation(runId, rec.id, body, amEmail || undefined);
      setEditing(false);
      onUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={cardClass} aria-labelledby={`rec-${rec.id}`}>
      <h3 id={`rec-${rec.id}`} style={{ margin: "0 0 0.35rem" }}>
        {recommendationTitle(rec)}
      </h3>
      <p className="muted" style={{ margin: 0 }}>
        Status: <strong>{rec.status}</strong>
        {rec.emailId ? ` · email ${rec.emailId}` : null}
      </p>
      {rec.narrativeDraft ? (
        <p style={{ margin: "0.5rem 0" }}>{rec.narrativeDraft}</p>
      ) : null}

      {rec.flags.length > 0 ? (
        <ul className="flags">
          {rec.flags.map((f) => (
            <li
              key={`${f.code}-${f.message}`}
              className={`flag--${f.severity}`}
            >
              {f.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="approval doc-clause">
        <strong className="doc-clause__label">Approval routing</strong>
        <ul className="flags" style={{ listStyle: "disc" }}>
          {approvalSummaryLines(rec.approval).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      {rec.evidence.length > 0 ? (
        <>
          <strong>Evidence</strong>
          <ul className="flags">
            {rec.evidence.map((e) => (
              <li key={`${e.source}-${e.detail}`}>
                {e.source}: {e.detail}
                {e.amount !== undefined ? ` (${formatMoney(e.amount)})` : ""}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {actionError ? (
        <p className="flag--error" role="alert">
          {actionError}
        </p>
      ) : null}

      {editing ? (
        <EditForm
          editAmount={editAmount}
          setEditAmount={setEditAmount}
          editSource={editSource}
          setEditSource={setEditSource}
          editTarget={editTarget}
          setEditTarget={setEditTarget}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={() => {
            const body: RecommendationPatchBody = {
              action: "edit",
              ...(editAmount ? { amount: Number(editAmount) } : {}),
              ...(editSource ? { sourceLine: editSource } : {}),
              ...(editTarget ? { targetLine: editTarget } : {}),
            };
            void sendPatch(body);
          }}
        />
      ) : (
        <RecActions
          rec={rec}
          busy={busy}
          onApprove={() => void sendPatch({ action: "approve" })}
          onReject={() => void sendPatch({ action: "reject" })}
          onEdit={() => setEditing(true)}
        />
      )}
    </article>
  );
}

function RecActions({
  rec,
  busy,
  onApprove,
  onReject,
  onEdit,
}: {
  rec: Recommendation;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onEdit: () => void;
}) {
  const terminal = isRecommendationActionTerminal(rec);

  if (terminal) {
    return (
      <p className="muted" style={{ marginTop: "0.75rem" }}>
        No further actions for this item.
      </p>
    );
  }

  return (
    <div className="rec-actions">
      <button
        type="button"
        className="button button--primary"
        disabled={busy}
        onClick={onApprove}
      >
        Approve
      </button>
      <button type="button" className="button" disabled={busy} onClick={onEdit}>
        Edit
      </button>
      <button
        type="button"
        className="button button--danger"
        disabled={busy}
        onClick={onReject}
      >
        Reject
      </button>
    </div>
  );
}

function EditForm({
  editAmount,
  setEditAmount,
  editSource,
  setEditSource,
  editTarget,
  setEditTarget,
  busy,
  onCancel,
  onSave,
}: {
  editAmount: string;
  setEditAmount: (v: string) => void;
  editSource: string;
  setEditSource: (v: string) => void;
  editTarget: string;
  setEditTarget: (v: string) => void;
  busy: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="edit-form" role="group" aria-label="Edit recommendation">
      <label>
        Amount
        <input
          type="number"
          value={editAmount}
          onChange={(e) => setEditAmount(e.target.value)}
        />
      </label>
      <label>
        Source line
        <input
          value={editSource}
          onChange={(e) => setEditSource(e.target.value)}
        />
      </label>
      <label>
        Target line
        <input
          value={editTarget}
          onChange={(e) => setEditTarget(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="button button--primary"
        disabled={busy}
        onClick={onSave}
      >
        Save edit
      </button>
      <button type="button" className="button" disabled={busy} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
