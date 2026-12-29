"use client";
import { Listings, MemberPage } from "@/components/LoanHistory";
import { ListingForm } from "@/components/ListingForm";
import { useSession } from "@/app/providers";
import { useRef } from "react";
export default function Page() {
  const { tools } = useSession();
  const modal = useRef<HTMLDialogElement>(null);
  return (
    <MemberPage>
      <div className="spread">
        <h1>My listings</h1>
        <button className="primary" onClick={() => modal.current?.showModal()}>
          Add listing
        </button>
      </div>
      <dialog ref={modal} aria-labelledby="add">
        <div className="stack">
          <h2 id="add">Add listing</h2>
          <ListingForm onDone={() => modal.current?.close()} />
        </div>
      </dialog>
      <Listings tools={tools.filter((t) => t.owned && !t.isDeleted)} />
    </MemberPage>
  );
}
