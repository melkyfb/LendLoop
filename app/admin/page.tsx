"use client";
import {
  Listings,
  LoanHistory,
  MemberPage,
  stamp,
} from "@/components/LoanHistory";
import { useSession } from "@/app/providers";
import { useState } from "react";
import type { Member } from "@/app/model";

function Badge({
  member,
}: {
  member: Pick<Member, "_id" | "isTrustedLender">;
}) {
  const { trust } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function toggle() {
    setBusy(true);
    setError(false);
    try {
      await trust(member._id, !member.isTrustedLender);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="spread">
      <span>{member._id}</span>
      <button className="secondary" disabled={busy} onClick={toggle}>
        {member.isTrustedLender ? "Remove badge" : "Grant badge"}
      </button>
      {error && <p role="alert">Couldn’t change this badge. Try again.</p>}
    </div>
  );
}
export default function Page() {
  const { members, allLoans, tools, logs } = useSession();
  return (
    <MemberPage admin>
      <h1>Admin</h1>
      <h2>Loans</h2>
      <LoanHistory loans={allLoans} view="admin" />
      <h2>Trusted lenders</h2>
      <section className="panel stack">
        <p>
          A badge marks a member as trusted. It grants no extra permissions.
        </p>
        {members.map((m) => (
          <Badge key={m._id} member={m} />
        ))}
      </section>
      <h2>Automation</h2>
      <section className="panel stack">
        {!logs.length && <p>No outcomes yet.</p>}
        {logs.map((log, i) => (
          <div className="spread" key={i}>
            <span>
              {log.eventType.replaceAll("_", " ")} · {log.status} {log.code}
            </span>
            <small>{stamp(log.time)}</small>
          </div>
        ))}
      </section>
      <h2>Listings</h2>
      <Listings moderation tools={tools} />
    </MemberPage>
  );
}
