"use client";
import { LoanHistory, MemberPage } from "@/components/LoanHistory";
import { useSession } from "@/app/providers";
export default function Page() {
  const { incoming } = useSession();
  return (
    <MemberPage>
      <h1>Incoming requests</h1>
      <LoanHistory loans={incoming} view="incoming" />
    </MemberPage>
  );
}
