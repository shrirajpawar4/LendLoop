import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Re-drives due pending outbox events and events stuck in "delivering".
crons.interval("redrive automation outbox", { minutes: 5 }, internal.automation.redrive, {});

export default crons;
