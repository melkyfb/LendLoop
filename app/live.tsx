"use client";
import { ClerkProvider, useAuth, useClerk } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import {
  ConvexReactClient,
  useAction,
  useConvexAuth,
  useConvex,
  useQuery,
  usePaginatedQuery,
} from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState, type ReactNode, Component } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Context } from "./context";
import type { Session } from "./model";

class ServiceBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="stack">
        <h2>Couldn’t load the board</h2>
        <p>Check your connection or sign in again.</p>
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
export default function Live({
  children,
  url,
  publishableKey,
}: {
  children: ReactNode;
  url: string;
  publishableKey: string;
}) {
  const [client] = useState(() => new ConvexReactClient(url));
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ConvexProviderWithClerk client={client} useAuth={useAuth}>
        <ServiceBoundary>
          <Bridge>{children}</Bridge>
        </ServiceBoundary>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
const opts = { initialNumItems: 40 };
function useRemaining({
  status,
  loadMore,
}: {
  status: string;
  loadMore: (count: number) => void;
}) {
  useEffect(() => {
    if (status === "CanLoadMore") loadMore(40);
  }, [status, loadMore]);
}
async function safe<T>(promise: Promise<T>) {
  try {
    return await promise;
  } catch (e) {
    throw Error(
      e instanceof ConvexError && typeof e.data === "string"
        ? e.data
        : "Could not save that change. Refresh and try again.",
    );
  }
}
function Bridge({ children }: { children: ReactNode }) {
  const clerk = useClerk(),
    auth = useAuth(),
    client = useConvex(),
    { isLoading, isAuthenticated } = useConvexAuth();
  const sync = useAction(api.users.sync);
  const [synced, setSynced] = useState(""),
    [failed, setFailed] = useState("");
  const identity = auth.sessionId;
  useEffect(() => {
    if (!identity || !isAuthenticated) return;
    let active = true;
    sync({}).then(
      () => {
        if (active) setSynced(identity);
      },
      () => {
        if (active) setFailed(identity);
      },
    );
    return () => {
      active = false;
    };
  }, [sync, isAuthenticated, identity]);
  const ready = !!identity && synced === identity && isAuthenticated;
  const me = useQuery(api.users.me, ready ? {} : "skip");
  const admin = me?.role === "admin";
  const guest = usePaginatedQuery(api.tools.listPublic, me ? "skip" : {}, opts);
  const catalog = usePaginatedQuery(
    api.tools.listAuthenticated,
    me ? {} : "skip",
    opts,
  );
  const retired = usePaginatedQuery(
    api.tools.retired,
    admin ? {} : "skip",
    opts,
  );
  const incoming = usePaginatedQuery(
    api.loans.mine,
    me ? { direction: "incoming" } : "skip",
    opts,
  );
  const outgoing = usePaginatedQuery(
    api.loans.mine,
    me ? { direction: "outgoing" } : "skip",
    opts,
  );
  const all = usePaginatedQuery(api.loans.listAll, admin ? {} : "skip", opts);
  const members = useQuery(api.users.list, admin ? {} : "skip");
  const logs = useQuery(api.automation.logs, admin ? {} : "skip");
  useRemaining(guest);
  useRemaining(catalog);
  useRemaining(retired);
  useRemaining(incoming);
  useRemaining(outgoing);
  useRemaining(all);
  const error =
    identity && (failed === identity || (!isLoading && !isAuthenticated))
      ? "Check your verified email and Clerk connection."
      : null;
  const value: Session = {
    demo: false,
    me: me ?? null,
    error,
    loading:
      !error &&
      (isLoading ||
        !auth.isLoaded ||
        (!!identity && !me) ||
        (me ? catalog : guest).status !== "Exhausted"),
    tools: me
      ? [...catalog.results, ...(admin ? retired.results : [])]
      : guest.results,
    outgoing: me ? outgoing.results : [],
    incoming: me ? incoming.results : [],
    allLoans: admin ? all.results : [],
    members: members ?? [],
    logs: logs ?? [],
    signIn: () => clerk.openSignIn({ forceRedirectUrl: location.href }),
    signOut: () => void clerk.signOut({ redirectUrl: "/" }),
    retry: () => location.reload(),
    create: (fields) => safe(client.mutation(api.tools.create, fields)),
    async update(id, fields) {
      await safe(
        client.mutation(api.tools.update, { ...fields, id: id as Id<"tools"> }),
      );
    },
    async remove(id) {
      await safe(client.mutation(api.tools.remove, { id: id as Id<"tools"> }));
    },
    async request(id, startDate, endDate) {
      await safe(
        client.mutation(api.loans.request, {
          toolId: id as Id<"tools">,
          startDate,
          endDate,
        }),
      );
    },
    async decide(id, action) {
      await safe(client.mutation(api.loans[action], { id: id as Id<"loans"> }));
    },
    async trust(id, value) {
      await safe(
        client.mutation(api.users.setTrustedLender, {
          userId: id as Id<"users">,
          value,
        }),
      );
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
