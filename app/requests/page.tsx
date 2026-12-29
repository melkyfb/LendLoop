"use client";
import { LoanHistory, MemberPage } from "@/components/LoanHistory";
import { useSession } from "@/app/providers";
export default function Page() {
  const { outgoing } = useSession();
  return (
    <MemberPage>
      <h1>My requests</h1>
      <LoanHistory loans={outgoing} view="requests" />
    </MemberPage>
  );
}
