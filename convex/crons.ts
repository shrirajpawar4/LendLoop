import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Re-drives due pending outbox events and events stuck in "delivering".
crons.interval("redrive automation outbox", { minutes: 5 }, internal.automation.redrive, {});

// Deletes uploaded photos older than 24h that no tool references.
crons.daily("cleanup orphan photos", { hourUTC: 3, minuteUTC: 30 }, internal.maintenance.cleanupOrphanPhotos, {});

export default crons;
