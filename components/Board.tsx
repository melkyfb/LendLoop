"use client";
import { toolPath } from "@/app/paths";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CookingPot,
  Drill,
  LayoutGrid,
  Search,
  Sprout,
  Tent,
  Toolbox,
} from "lucide-react";
import { categories, type Tool } from "@/app/model";
import { useSession } from "@/app/providers";
import { Illustration } from "./Illustration";

export const labels = {
  power_tools: "Power tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  other: "Other",
};
const icons = {
  all: LayoutGrid,
  power_tools: Drill,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  other: Toolbox,
};
export function Board() {
  const { loading, tools, me, error, filter, more } = useSession();
  const [category, setCategory] = useState<keyof typeof icons>("all");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filter) return;
    const timer = setTimeout(
      () =>
        filter({
          search: query.trim() || undefined,
          category: category === "all" ? undefined : category,
        }),
      180,
    );
    return () => clearTimeout(timer);
  }, [query, category, filter]);
  const matches = filter
    ? tools
    : tools.filter(
        (tool) =>
          !tool.isDeleted &&
          (category === "all" || tool.category === category) &&
          tool.name.toLowerCase().includes(query.trim().toLowerCase()),
      );
  function reset() {
    setCategory("all");
    setQuery("");
    search.current?.focus();
  }
  return (
    <>
      <div className="discovery">
        <h1>What do you need to borrow?</h1>
        <form
          role="search"
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            results.current?.focus();
            results.current?.scrollIntoView({ block: "start" });
          }}
        >
          <Search size={22} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            maxLength={80}
            aria-label="Search tools by name"
            placeholder="Search tools by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="primary" aria-label="Search">
            <ArrowRight size={22} />
          </button>
        </form>
        <div className="filters" role="group" aria-label="Categories">
          {(["all", ...categories] as const).map((key) => {
            const Icon = icons[key];
            return (
              <button
                key={key}
                aria-pressed={category === key}
                onClick={() => setCategory(key)}
              >
                <Icon size={17} />
                {key === "all" ? "All" : labels[key]}
              </button>
            );
          })}
        </div>
      </div>
      <div tabIndex={-1} ref={results} className="results">
        <div role="status" className="sr">
          {loading ? "Loading tools" : matches.length + " results"}
        </div>
        {loading ? (
          <p>Loading tools…</p>
        ) : matches.length ? (
          <div className="inventory">
            {matches.map((tool) => (
              <Card tool={tool} key={tool._id} signedIn={!!me} />
            ))}
          </div>
        ) : (
          !error && (
            <div className="empty">
              {category !== "all" || query.trim() ? (
                <>
                  <h2>No tools match your filters</h2>
                  <button onClick={reset}>Reset filters</button>
                </>
              ) : (
                <>
                  <h2>No tools listed yet</h2>
                  {me && (
                    <Link className="button" href="/listings">
                      List a tool
                    </Link>
                  )}
                </>
              )}
            </div>
          )
        )}
      </div>
      {more && (
        <button className="secondary" onClick={more}>
          Load more tools
        </button>
      )}
    </>
  );
}
function Card({ tool, signedIn }: { tool: Tool; signedIn: boolean }) {
  return (
    <Link className="tool" href={toolPath(tool._id)}>
      <Illustration tool={tool} />
      <div className="tool-info">
        <div>
          <span className="muted">{labels[tool.category]}</span>
          <h2>{tool.name}</h2>
        </div>
        <ArrowUpRight size={21} />
      </div>
      {signedIn && (
        <div className="tool-status">
          <span className="badge">
            {tool.isAvailable ? "Available" : "On loan"}
          </span>
          <span>{tool.condition} condition</span>
          {tool.isTrustedLender && <span>Trusted lender</span>}
          <p>{tool.description}</p>
        </div>
      )}
    </Link>
  );
}
