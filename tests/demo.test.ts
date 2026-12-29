import { expect, it } from "vitest";
import { seed, preview } from "../app/demo";
it("isolates guest data and resolves competing requests", async () => {
  const db = seed(),
    view = (id: string) => preview(db, id, () => {});
  expect(Object.keys(view("").tools[0]).sort()).toEqual([
    "_id",
    "category",
    "name",
  ]);
  const day = Math.floor(Date.now() / 86400000) * 86400000;
  await view("maya").request("1", day, day);
  await view("sam").request("1", day, day);
  const id = view("maya").outgoing[0]._id;
  await expect(view("alex").decide(id, "approve")).rejects.toThrow();
  await view("eli").decide(id, "approve");
  expect(view("sam").outgoing[0].status).toBe("declined");
  expect(view("maya").tools[0].isAvailable).toBe(false);
  await view("eli").decide(id, "markReturned");
  expect(view("maya").tools[0].isAvailable).toBe(true);
  expect(view("maya").outgoing[0].events).toHaveLength(3);
});
