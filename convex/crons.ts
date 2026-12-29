import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.interval(
  "Recover interrupted notification jobs",
  { minutes: 5 },
  internal.automation.recoverQueue,
  {},
);
export default crons;
