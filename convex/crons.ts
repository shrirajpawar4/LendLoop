import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { appConfig } from "../config/app.config";

const crons = cronJobs();

// Re-drives due pending outbox events and events stuck in "delivering".
crons.interval("redrive automation outbox", { minutes: 5 }, internal.automation.redrive, {});

// Deletes uploaded photos older than 24h that no tool references.
crons.daily("cleanup orphan photos", { hourUTC: 3, minuteUTC: 30 }, internal.maintenance.cleanupOrphanPhotos, {});

// Wakes the Serverless n8n container before its 09:00 UTC reminder schedule (see appConfig.n8nWake).
if (appConfig.n8nWake.enabled) {
  crons.daily(
    "wake n8n",
    { hourUTC: appConfig.n8nWake.hourUtc, minuteUTC: appConfig.n8nWake.minuteUtc },
    internal.maintenance.wakeN8n,
    {},
  );
}

export default crons;
