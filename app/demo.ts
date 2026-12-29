import {
  categories,
  type Fields,
  type Loan,
  type Member,
  type Session,
  type Tool,
} from "./model";
const day = 86400000;
const names = ["Maya Chen", "Eli Brooks", "Sam Rivera", "Alex Morgan"];
export const personas: Member[] = names.map((displayName, index) => ({
  _id: ["maya", "eli", "sam", "alex"][index],
  displayName,
  isTrustedLender: displayName === names[1],
  role: displayName === names[3] ? "admin" : "user",
}));
type Item = Fields & {
  _id: string;
  owner: string;
  isDeleted: boolean;
  isAvailable: boolean;
};
type RecordLoan = Omit<Loan, "otherName"> & { borrower: string; owner: string };
export type Database = { items: Item[]; loans: RecordLoan[]; people: Member[] };
export function seed(): Database {
  const notes = [
    "18V cordless drill with two batteries, charger and a set of bits.",
    "Bypass blades for live stems up to 20 mm. Wipe clean after use.",
    "Five-quart bowl with whisk, paddle and dough hook.",
    "Two-person tent with rainfly, groundsheet and pegs.",
    "Electric washer with a 6 m hose and two spray tips.",
    "Includes a dust bag. Bring your own 125 mm sanding discs.",
    "Round point steel blade and wooden handle.",
    "Enamelled cast iron, 5 litres. Hand wash only.",
    "Two burners and a windscreen. Fuel is not included.",
    "Six steps with non-slip feet.",
  ];
  const items: Item[] = [
    "Cordless drill",
    "Pruning shears",
    "Stand mixer",
    "Camping tent",
    "Pressure washer",
    "Orbital sander",
    "Garden shovel",
    "Dutch oven",
    "Camping stove",
    "Folding ladder",
  ].map((name, i) => ({
    _id: String(i + 1),
    name,
    category: categories[i % 5],
    owner: i === 6 ? "maya" : i === 8 ? "sam" : "eli",
    condition: i % 4 === 2 ? "new" : i === 6 ? "fair" : "good",
    description: notes[i],
    isAvailable: i !== 4,
    isDeleted: false,
  }));
  const today = Math.floor(Date.now() / day) * day;
  return {
    items,
    people: structuredClone(personas),
    loans: [
      {
        _id: "earlier",
        toolId: "5",
        toolName: items[4].name,
        owner: "eli",
        borrower: "sam",
        startDate: today - 5 * day,
        endDate: today - 2 * day,
        status: "approved",
        reminderCount: 1,
        lastReminderAt: today - day + 9 * 3600000,
        events: [
          { time: today - 6 * day, transition: "pending" },
          { time: today - 5 * day, transition: "approved" },
        ],
      },
    ],
  };
}
export function preview(
  db: Database,
  id: string,
  save: () => void,
): Omit<Session, "signIn" | "signOut" | "retry"> {
  const person = (key: string) => db.people.find((p) => p._id === key);
  const me = person(id) ?? null,
    admin = me?.role === "admin";
  function check(
    ok: unknown,
    message = "This action is unavailable.",
  ): asserts ok {
    if (!ok) throw Error(message);
  }
  function item(key: string) {
    const t = db.items.find((i) => i._id === key && !i.isDeleted);
    check(t && me);
    return t;
  }
  function editable(key: string) {
    const t = item(key);
    check(t.isAvailable && (t.owner === id || admin));
    return t;
  }
  const list = (direction: "owner" | "borrower" | "admin") =>
    db.loans
      .filter((l) => (direction === "admin" ? admin : l[direction] === id))
      .map((l) => ({
        ...l,
        otherName:
          direction === "admin"
            ? l.borrower
            : person(direction === "owner" ? l.borrower : l.owner)!.displayName,
      }));
  const change = (l: RecordLoan, status: Loan["status"], reason?: string) => {
    l.status = status;
    l.events.push({ transition: status, time: Date.now(), reason });
  };
  const pending = (key: string) =>
    db.loans.filter((l) => l.toolId === key && l.status === "pending");
  const tools: Tool[] = db.items
    .filter((t) => admin || (!t.isDeleted && (me || t.isAvailable)))
    .map(({ owner, ...t }) =>
      me
        ? {
            ...t,
            owned: owner === id,
            isTrustedLender: person(owner)?.isTrustedLender,
          }
        : { _id: t._id, name: t.name, category: t.category },
    );
  return {
    demo: true,
    loading: false,
    error: null,
    me,
    tools,
    incoming: list("owner"),
    outgoing: list("borrower"),
    allLoans: list("admin"),
    members: admin ? db.people : [],
    logs: admin
      ? db.loans
          .filter((l) => l.lastReminderAt)
          .map((l) => ({
            time: l.lastReminderAt!,
            eventType: "overdue_reminder",
            status: "sent",
          }))
      : [],
    async create(fields) {
      check(me);
      const key = crypto.randomUUID();
      db.items.unshift({
        ...fields,
        owner: id,
        _id: key,
        isDeleted: false,
        isAvailable: true,
      });
      save();
      return key;
    },
    async update(key, fields) {
      Object.assign(editable(key), fields);
      save();
    },
    async remove(key) {
      Object.assign(admin ? item(key) : editable(key), {
        isDeleted: true,
        isAvailable: false,
      });
      pending(key).forEach((l) => change(l, "declined", "Listing retired"));
      save();
    },
    async request(key, startDate, endDate) {
      const t = item(key),
        today = Math.floor(Date.now() / day) * day;
      check(
        t.isAvailable && t.owner !== id,
        "This tool is no longer available.",
      );
      check(
        startDate >= today &&
          endDate >= startDate &&
          startDate % day === 0 &&
          endDate % day === 0,
        "Check the requested dates.",
      );
      const active = pending(key).filter((l) => l.endDate >= today);
      check(
        !active.some((l) => l.borrower === id),
        "You already have a pending request.",
      );
      check(active.length < 25, "This tool has too many requests.");
      pending(key)
        .filter((l) => l.endDate < today)
        .forEach((l) => change(l, "declined", "Expired"));
      db.loans.unshift({
        _id: crypto.randomUUID(),
        toolId: key,
        toolName: t.name,
        owner: t.owner,
        borrower: id,
        startDate,
        endDate,
        status: "pending",
        reminderCount: 0,
        events: [{ transition: "pending", time: Date.now() }],
      });
      save();
    },
    async decide(key, action) {
      const loan = db.loans.find((l) => l._id === key);
      check(loan && loan.owner === id);
      const t = db.items.find((t) => t._id === loan.toolId);
      check(t && (!t.isDeleted || action === "markReturned"));
      if (action === "markReturned") {
        check(loan.status === "approved");
        change(loan, "returned");
        t.isAvailable = !t.isDeleted;
      } else {
        check(loan.status === "pending");
        if (action === "approve") {
          check(
            t.isAvailable && loan.endDate + day > Date.now(),
            "These dates are no longer available.",
          );
          t.isAvailable = false;
          change(loan, "approved");
          pending(t._id).forEach((l) =>
            change(l, "declined", "Another request approved"),
          );
        } else change(loan, "declined");
      }
      save();
    },
    async trust(key, value) {
      const p = person(key);
      check(admin && p);
      p.isTrustedLender = value;
      save();
    },
  };
}
