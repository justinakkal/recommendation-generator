import type { ReactNode } from "react";
import { ApiError } from "../api/client";

type Props = {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Something went wrong.";
}

export function AsyncState({
  loading,
  error,
  empty,
  emptyMessage,
  children,
}: Props) {
  if (loading) {
    return (
      <div className="state" role="status">
        Loading…
      </div>
    );
  }

  if (error) {
    return (
      <div className="state state--error" role="alert">
        <strong>Could not load data</strong>
        <p className="muted">{errorMessage(error)}</p>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="state">
        <p>{emptyMessage ?? "No items to show."}</p>
      </div>
    );
  }

  return <>{children}</>;
}