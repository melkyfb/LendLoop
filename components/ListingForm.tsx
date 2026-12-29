"use client";
import { useId, useState } from "react";
import { useSession } from "@/app/providers";
import { categories, type Fields } from "@/app/model";
import { labels } from "./Board";

export function ListingForm({
  toolId,
  onDone,
}: {
  toolId?: string;
  onDone?: () => void;
}) {
  const prefix = useId();
  const { me, tools, create, update } = useSession();
  const current = tools.find((t) => t._id === toolId && !t.isDeleted);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (
    toolId &&
    (!current?.isAvailable || (!current.owned && me?.role !== "admin"))
  )
    return <p role="alert">This listing can’t be edited right now.</p>;
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const fields: Fields = {
      name: String(data.get("name")).trim(),
      description: String(data.get("description")).trim(),
      category: data.get("category") as Fields["category"],
      condition: data.get("condition") as Fields["condition"],
    };
    if (fields.name.length < 2 || !fields.description)
      return setError(
        "Enter a name of at least two characters and a description.",
      );
    if (
      /@|https?:|www\.|\b\S+\.[a-z]{2,}\b|(?:\d[ .()+-]*){7}/i.test(fields.name)
    )
      return setError("Remove contact details or links from the name.");
    setBusy(true);
    setError("");
    try {
      if (toolId) await update(toolId, fields);
      else {
        await create(fields);
        form.reset();
      }
      onDone?.();
    } catch {
      setError("Couldn’t save this listing. Check the details and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="stack">
      <label>
        Tool name
        <input
          name="name"
          defaultValue={current?.name}
          required
          minLength={2}
          maxLength={80}
          aria-describedby={prefix + "-public"}
        />
      </label>
      <small id={prefix + "-public"}>
        Names are public. Leave out personal details, contact information and
        links.
      </small>
      <div className="fields">
        <label>
          Category
          <select
            name="category"
            required
            defaultValue={current?.category ?? ""}
          >
            <option value="" disabled>
              Choose category
            </option>
            {categories.map((key) => (
              <option key={key} value={key}>
                {labels[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select
            name="condition"
            required
            defaultValue={current?.condition ?? ""}
          >
            <option value="" disabled>
              Choose condition
            </option>
            <option value="new">New</option>
            <option value="good">Good</option>
            <option value="fair">Fair</option>
          </select>
        </label>
      </div>
      <label>
        Description
        <textarea
          name="description"
          rows={4}
          required
          maxLength={500}
          defaultValue={current?.description}
          aria-describedby={prefix + "-notes"}
        />
      </label>
      <small id={prefix + "-notes"}>
        Describe what’s included. Leave out contact and pickup details.
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : toolId ? "Save changes" : "Publish listing"}
        </button>
        {onDone && (
          <button
            type="button"
            disabled={busy}
            className="secondary"
            onClick={onDone}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
