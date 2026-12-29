"use client";
import { toolPath } from "@/app/paths";
import { useId, useRef, useState, type ReactNode } from "react";
import { useSession } from "@/app/providers";
import type { Loan, Tool } from "@/app/model";
import { ListingForm } from "./ListingForm";
import Link from "next/link";

export function MemberPage({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: ReactNode;
}) {
  const { loading, error, me, signIn } = useSession();
  if (error) return null;
  if (loading) return <p role="status">Loading…</p>;
  if (!me)
    return (
      <div className="stack">
        <h1>Sign in to continue</h1>
        <div>
          <button onClick={signIn}>Sign in</button>
        </div>
      </div>
    );
  if (admin && me.role !== "admin")
    return <p role="alert">Admin access required</p>;
  return (
    <div className="stack" key={me._id}>
      {children}
    </div>
  );
}

function Confirm({
  label,
  title,
  message,
  action,
  danger = false,
}: {
  label: string;
  title: string;
  message: string;
  action: () => Promise<void>;
  danger?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      await action();
      dialog.current?.close();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={danger ? "secondary" : "primary"}
        onClick={() => {
          setError(false);
          dialog.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="stack">
          <h2 id={id}>{title}</h2>
          <p>{message}</p>
          {error && (
            <p role="alert">
              Couldn’t save this change. Check the current status and try again.
            </p>
          )}
          <div className="row">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              disabled={busy}
              className={danger ? "danger" : "primary"}
              onClick={confirm}
            >
              {busy ? "Saving…" : "Confirm"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});
export function stamp(time: number) {
  return new Date(time).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function LoanHistory({
  loans,
  view,
}: {
  loans: Loan[];
  view: "incoming" | "requests" | "admin";
}) {
  const { decide } = useSession();
  if (!loans.length)
    return (
      <p className="panel">No {view === "admin" ? "loans" : "requests"} yet.</p>
    );
  return loans.map((l) => (
    <article key={l._id} className="stack panel">
      <div className="spread">
        <h2>{l.toolName}</h2>
        <span className="badge" role="status">
          {capitalize(l.status)}
        </span>
      </div>
      <div>
        <p>
          {view === "incoming"
            ? "Borrower"
            : view === "requests"
              ? "Lender"
              : "Lender / borrower"}{" "}
          · {l.otherName}
        </p>
        <p className="muted">
          {date.format(l.startDate)} – {date.format(l.endDate)} UTC
        </p>
      </div>
      <div className="spread">
        <details style={{ maxWidth: "100%" }}>
          <summary className="secondary">Activity</summary>
          <ol>
            {l.events.map((event, i) => (
              <li key={i}>
                {capitalize(event.transition)}{" "}
                {event.reason && "· " + event.reason}
                <br />
                <small>{stamp(event.time)}</small>
              </li>
            ))}
          </ol>
        </details>
        <small>
          Reminders sent · {l.reminderCount}
          {l.lastReminderAt && " · Last sent " + stamp(l.lastReminderAt)}
        </small>
      </div>
      {view === "incoming" && l.status === "pending" && (
        <div className="row">
          <Confirm
            label="Approve"
            title={`Approve ${l.toolName} for ${l.otherName}?`}
            message="This reserves the tool immediately and declines all other pending requests for it."
            action={() => decide(l._id, "approve")}
          />
          <Confirm
            danger
            label="Decline"
            title={`Decline ${l.otherName}’s request for ${l.toolName}?`}
            message="The borrower will need to submit a new request."
            action={() => decide(l._id, "decline")}
          />
        </div>
      )}
      {view === "incoming" && l.status === "approved" && (
        <div>
          <Confirm
            label="Mark returned"
            title={`Has ${l.otherName} returned ${l.toolName}?`}
            message="Neighbors will be able to request this tool again."
            action={() => decide(l._id, "markReturned")}
          />
        </div>
      )}
    </article>
  ));
}

export function Listings({
  tools,
  moderation = false,
}: {
  tools: Tool[];
  moderation?: boolean;
}) {
  const { remove } = useSession();
  const [edit, setEdit] = useState<string>();
  const modal = useRef<HTMLDialogElement>(null);
  if (!tools.length) return <p>No listings yet.</p>;
  return (
    <>
      <dialog
        ref={modal}
        aria-labelledby="editing"
        onClose={() => setEdit(undefined)}
      >
        <div className="stack">
          <h2 id="editing">Edit listing</h2>
          {edit && (
            <ListingForm toolId={edit} onDone={() => modal.current?.close()} />
          )}
        </div>
      </dialog>
      {tools.map((t) => (
        <article className="panel stack" key={t._id}>
          <div className="spread">
            <h3>
              {t.isDeleted ? (
                t.name
              ) : (
                <Link href={toolPath(t._id)}>{t.name}</Link>
              )}
            </h3>
            <span className="badge">
              {t.isDeleted
                ? "Retired"
                : t.isAvailable
                  ? "Available"
                  : "On loan"}
            </span>
          </div>
          {moderation && <p>{t.description}</p>}
          {(t.isAvailable || moderation) && !t.isDeleted && (
            <div className="row">
              {t.isAvailable && (
                <button
                  onClick={() => {
                    setEdit(t._id);
                    modal.current?.showModal();
                  }}
                >
                  Edit listing
                </button>
              )}
              <Confirm
                danger
                label="Retire"
                title={`Retire ${t.name}?`}
                message={
                  t.isAvailable
                    ? "This removes the listing from the board and declines pending requests. Loan history stays available."
                    : "This hides the listing. The current loan stays open until the owner confirms its return."
                }
                action={() => remove(t._id)}
              />
            </div>
          )}
        </article>
      ))}
    </>
  );
}
