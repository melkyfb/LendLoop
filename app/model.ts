export const categories = [
  "power_tools",
  "garden",
  "kitchen",
  "camping",
  "other",
] as const;
export type Fields = {
  name: string;
  category: (typeof categories)[number];
  condition: "new" | "good" | "fair";
  description: string;
};
export type Tool = Pick<Fields, "name" | "category"> &
  Partial<Fields> & {
    _id: string;
    isAvailable?: boolean;
    isDeleted?: boolean;
    owned?: boolean;
    isTrustedLender?: boolean;
  };
export type Member = {
  _id: string;
  displayName: string;
  role: "admin" | "user";
  isTrustedLender: boolean;
};
export type Loan = {
  _id: string;
  toolId: string;
  toolName: string;
  startDate: number;
  endDate: number;
  status: "pending" | "approved" | "declined" | "returned";
  otherName: string;
  reminderCount: number;
  lastReminderAt?: number;
  events: { time: number; transition: string; reason?: string }[];
};
export type Session = {
  demo: boolean;
  filter?: (value: { search?: string; category?: Fields["category"] }) => void;
  more?: () => void;
  loading: boolean;
  error: string | null;
  me: Member | null;
  tools: Tool[];
  outgoing: Loan[];
  incoming: Loan[];
  allLoans: Loan[];
  members: Pick<Member, "_id" | "isTrustedLender">[];
  logs: { time: number; eventType: string; status: string; code?: string }[];
  signIn: () => void;
  signOut: () => void;
  retry: () => void;
  create: (fields: Fields) => Promise<string>;
  update: (id: string, fields: Fields) => Promise<void>;
  remove: (id: string) => Promise<void>;
  request: (id: string, startDate: number, endDate: number) => Promise<void>;
  decide: (
    id: string,
    action: "approve" | "decline" | "markReturned",
  ) => Promise<void>;
  trust: (id: string, value: boolean) => Promise<void>;
};
