"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useRef, useSyncExternalStore } from "react";
import { Menu, LogOut, UserRound } from "lucide-react";
import { useSession } from "@/app/providers";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function Header() {
  const { me, signIn, signOut, demo, error, retry, loading } = useSession();
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const links = [
    ["/", "Tool board"],
    ["/listings", "My listings"],
    ["/requests", "My requests"],
    ["/incoming", "Incoming requests"],
  ];
  if (me?.role === "admin") links.push(["/admin", "Admin"]);
  function close() {
    menu.current?.removeAttribute("open");
  }
  const nav = links.map(([url, label]) => (
    <Link
      key={url}
      onClick={close}
      aria-current={pathname === url ? "page" : undefined}
      href={url}
    >
      {label}
    </Link>
  ));
  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header>
        <div className="spread shell">
          <Link href="/" className="brand" onClick={close}>
            <Image
              src={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/mark.svg"}
              alt=""
              width={42}
              height={42}
            />
            LendLoop
          </Link>
          {me ? (
            <>
              <nav className="wide">{nav}</nav>
              <details
                ref={menu}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) close();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    close();
                    menu.current?.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary>
                  <Menu size={18} />
                  <span className="small">Menu</span>
                  <span className="wide">{me.displayName}</span>
                </summary>
                <nav className="stack panel">
                  <span className="small">{me.displayName}</span>
                  <div className="small">{nav}</div>
                  {demo && (
                    <button
                      className="secondary"
                      onClick={() => {
                        close();
                        signIn();
                      }}
                    >
                      Demo account
                    </button>
                  )}
                  <button
                    onClick={() => {
                      close();
                      signOut();
                    }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </nav>
              </details>
            </>
          ) : (
            <button disabled={loading} onClick={signIn}>
              <UserRound size={17} />
              Sign in
            </button>
          )}
        </div>
      </header>
      {!online && (
        <div className="notice" role="alert">
          You’re offline. Reconnect to see current listings.
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          {error} <button onClick={retry}>Retry</button>
        </div>
      )}
    </>
  );
}
