"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useRef, useState } from "react";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { useSession } from "@/app/providers";
import { labels } from "@/components/Board";
import { Illustration } from "@/components/Illustration";
import { ListingForm } from "@/components/ListingForm";
import type { Tool } from "@/app/model";

export default function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { me, tools, signIn, loading, error } = useSession();
  const tool = tools.find((t) => t._id === id && !t.isDeleted);
  const [editing, setEditing] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  return (
    <div className="stack">
      <Link href="/" className="text-link">
        <ArrowLeft size={17} />
        Tool board
      </Link>
      {loading ? (
        <p role="status">Loading tool…</p>
      ) : !tool ? (
        !error && <h1>Tool unavailable</h1>
      ) : (
        <div className="detail">
          <div className="stack">
            <Illustration tool={tool} />
            <span className="muted">{labels[tool.category]}</span>
            <h1>{tool.name}</h1>
            {me && (
              <>
                <div className="row">
                  <span className="badge">
                    {tool.isAvailable ? "Available" : "On loan"}
                  </span>
                  <span className="condition">{tool.condition} condition</span>
                </div>
                <p>{tool.description}</p>
                {tool.isTrustedLender && (
                  <div className="row">
                    <BadgeCheck size={19} />
                    Trusted lender{" "}
                    <small>Marked as trusted by an administrator.</small>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="panel stack">
            {!me ? (
              <>
                <h2>Want to borrow this?</h2>
                <p>
                  Sign in to see the condition, check availability and request
                  dates.
                </p>
                <button className="primary" onClick={signIn}>
                  Sign in to borrow
                </button>
              </>
            ) : tool.owned ? (
              <>
                <h2>Your listing</h2>
                {editing ? (
                  <ListingForm
                    toolId={id}
                    onDone={() => {
                      setEditing(false);
                      requestAnimationFrame(() => edit.current?.focus());
                    }}
                  />
                ) : tool.isAvailable ? (
                  <button ref={edit} onClick={() => setEditing(true)}>
                    Edit listing
                  </button>
                ) : (
                  <p>You can edit this listing after the tool is returned.</p>
                )}
                <Link className="text-link" href="/incoming">
                  Incoming requests
                </Link>
              </>
            ) : (
              <Request key={me._id + id} tool={tool} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function Request({ tool }: { tool: Tool }) {
  const { request, outgoing } = useSession();
  const router = useRouter();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const pending = outgoing.some(
    (l) =>
      l.toolId === tool._id &&
      l.status === "pending" &&
      l.endDate >= Date.parse(today),
  );
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(tool._id, Date.parse(start), Date.parse(end));
      router.push("/requests");
    } catch {
      setError(
        "Couldn’t send the request. Check availability and dates, then try again.",
      );
      setBusy(false);
    }
  }
  const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (pending)
    return (
      <>
        <h2>Request pending</h2>
        <Link className="text-link" href="/requests">
          My requests
        </Link>
      </>
    );
  return (
    <>
      <h2>Borrow this tool</h2>
      {!tool.isAvailable && (
        <p role="status">
          This tool is on loan. You can request it once it’s returned.
        </p>
      )}
      {(tool.isAvailable || start || end) && (
        <form className="stack" onSubmit={submit}>
          <div className="fields">
            <label>
              Start date
              <input
                type="date"
                required
                min={today}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                required
                min={start || today}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          <small>Dates are in UTC and include the last day.</small>
          <p aria-live="polite">
            {days > 0
              ? days +
                " day" +
                (days === 1 ? "" : "s") +
                " · " +
                start +
                " to " +
                end
              : "Choose dates to see the loan duration."}
          </p>
          <p className="muted">
            Arrange pickup directly with your neighbor after approval.
          </p>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy || !tool.isAvailable}>
            {busy ? "Sending…" : "Request to borrow"}
          </button>
        </form>
      )}
    </>
  );
}
