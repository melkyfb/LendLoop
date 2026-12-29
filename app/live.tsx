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
import { usePathname } from "next/navigation";
import type { Session, Fields } from "./model";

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
  const path = usePathname();
  const admin = me?.role === "admin" && path === "/admin";
  const board = path === "/";
  const [filter, setFilter] = useState<{
    search?: string;
    category?: Fields["category"];
  }>({});
  const detailId = path.startsWith("/tools/") ? path.slice(7) : "";
  const detail = useQuery(
    api.tools.detail,
    detailId ? { id: detailId, member: !!me } : "skip",
  );
  const guest = usePaginatedQuery(
    api.tools.listPublic,
    !me && board ? filter : "skip",
    opts,
  );
  const catalog = usePaginatedQuery(
    api.tools.listAuthenticated,
    me && board ? filter : admin ? {} : "skip",
    opts,
  );
  const mine = usePaginatedQuery(
    api.tools.owned,
    me && path === "/listings" ? {} : "skip",
    opts,
  );
  const retired = usePaginatedQuery(
    api.tools.retired,
    admin ? {} : "skip",
    opts,
  );
  const incoming = usePaginatedQuery(
    api.loans.mine,
    me && path === "/incoming" ? { direction: "incoming" } : "skip",
    opts,
  );
  const outgoing = usePaginatedQuery(
    api.loans.mine,
    me && (path === "/requests" || detailId)
      ? { direction: "outgoing" }
      : "skip",
    opts,
  );
  const all = usePaginatedQuery(api.loans.listAll, admin ? {} : "skip", opts);
  const members = usePaginatedQuery(api.users.list, admin ? {} : "skip", opts);
  const logs = useQuery(api.automation.logs, admin ? {} : "skip");
  useRemaining(members);
  useRemaining(mine);
  useRemaining(retired);
  useRemaining(incoming);
  useRemaining(outgoing);
  useRemaining(all);
  useRemaining(
    admin ? catalog : { status: "skip", loadMore: catalog.loadMore },
  );
  const page = me ? catalog : guest;
  const pending = board
    ? page.status === "LoadingFirstPage"
    : detailId
      ? detail === undefined
      : !!me &&
        (path === "/listings"
          ? mine.isLoading
          : path === "/requests"
            ? outgoing.isLoading
            : path === "/incoming"
              ? incoming.isLoading
              : admin && all.isLoading);
  const error =
    identity && (failed === identity || (!isLoading && !isAuthenticated))
      ? "Check your verified email and Clerk connection."
      : null;
  const value: Session = {
    demo: false,
    me: me ?? null,
    error,
    loading:
      !error && (isLoading || !auth.isLoaded || (!!identity && !me) || pending),
    filter: setFilter,
    more:
      board && page.status === "CanLoadMore"
        ? () => page.loadMore(40)
        : undefined,
    tools: detailId
      ? detail
        ? [detail]
        : []
      : path === "/listings"
        ? mine.results
        : admin
          ? [...catalog.results, ...retired.results]
          : page.results,
    outgoing: me ? outgoing.results : [],
    incoming: me ? incoming.results : [],
    allLoans: admin ? all.results : [],
    members: admin ? members.results : [],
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
