"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Context } from "./context";
import { seed, preview, personas, type Database } from "./demo";

export { useSession } from "./context";

const dataKey = "lendloop.preview.v1",
  identityKey = "lendloop.persona";
export default function Sandbox({ children }: { children: ReactNode }) {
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
      <div className="notice">
        Demo · Sample data stored in your browser. Do not enter personal
        details.
      </div>
      {children}
      <dialog ref={dialog} aria-labelledby="preview-title">
        <div className="stack">
          <h2 id="preview-title">Try LendLoop</h2>
          <p className="muted">
            Demo accounts use sample data saved in this browser. Try requesting
            a drill as {personas[0].displayName}, then approve it as{" "}
            {personas[1].displayName}.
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
