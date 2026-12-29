"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Context } from "./context";
import { seed, preview, personas, type Database } from "./demo";
import Live from "./live";
export { useSession } from "./context";

const dataKey = "lendloop.preview.v1",
  identityKey = "lendloop.persona";
function Sandbox({ children }: { children: ReactNode }) {
  const [db, setDb] = useState(seed),
    [id, setId] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function refresh() {
      const stored = localStorage.getItem(dataKey);
      if (stored) {
        try {
          setDb(JSON.parse(stored) as Database);
        } catch {
          setDb(seed());
        }
      } else setDb(seed());
      setId(sessionStorage.getItem(identityKey) || "");
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  function choose(key: string) {
    sessionStorage.setItem(identityKey, key);
    setId(key);
    dialog.current?.close();
  }
  const copy = structuredClone(db);
  const view = preview(copy, id, () => {
    localStorage.setItem(dataKey, JSON.stringify(copy));
    setDb(structuredClone(copy));
  });
  return (
    <Context.Provider
      value={{
        ...view,
        signIn: () => dialog.current?.showModal(),
        signOut: () => choose(""),
        retry: () => location.reload(),
      }}
    >
      {children}
      <dialog ref={dialog} aria-labelledby="preview-title">
        <div className="stack">
          <h2 id="preview-title">Try LendLoop</h2>
          <p className="muted">
            Demo accounts use sample data saved in this browser. Try requesting
            a drill as Maya, then approve it as Eli.
          </p>
          {personas.map((p, i) => (
            <button
              type="button"
              key={p._id}
              className="secondary spread"
              onClick={() => choose(p._id)}
            >
              {p.displayName}
              <small>{["Borrower", "Lender", "Borrower", "Admin"][i]}</small>
            </button>
          ))}
          <div className="spread">
            <button
              className="secondary"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              className="text-link"
              onClick={() => {
                if (confirm("Replace all changes to the sample data?")) {
                  const data = seed();
                  localStorage.setItem(dataKey, JSON.stringify(data));
                  setDb(data);
                  choose("");
                }
              }}
            >
              Reset demo
            </button>
          </div>
        </div>
      </dialog>
    </Context.Provider>
  );
}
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
