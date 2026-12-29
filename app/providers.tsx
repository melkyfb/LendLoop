"use client";
import type { ReactNode } from "react";
import Live from "./live";
import Sandbox from "./Sandbox";
export { useSession } from "./context";
export default function Providers({ children }: { children: ReactNode }) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL,
    key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (process.env.NEXT_PUBLIC_DEMO === "true" || (!url && !key))
    return <Sandbox>{children}</Sandbox>;
  if (!url || !key)
    return (
      <p role="alert">Finish setting up Clerk and Convex to open LendLoop.</p>
    );
  return (
    <Live url={url} publishableKey={key}>
      {children}
    </Live>
  );
}
