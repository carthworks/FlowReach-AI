/**
 * Background worker: run with `npm run worker` next to `npm run dev`.
 * Inbound messages run one at a time per process (concurrency 1 keeps
 * each contact's messages in order); sends and timers run in parallel.
 */
import { Worker } from "bullmq";
import { validateEnv } from "@/lib/env";
import { QUEUE, redis, type InboundJob, type OutboundJob, type TimerJob } from "@/lib/queue";
import { processInbound, processTimer } from "@/services/automation";
import { sendQueuedMessage } from "@/services/outbound";

validateEnv();
const connection = redis();

const workers = [
  new Worker<InboundJob>(QUEUE.inbound, (job) => processInbound(job.data), { connection, concurrency: 1 }),
  new Worker<OutboundJob>(QUEUE.outbound, (job) => sendQueuedMessage(job.data.messageId), {
    connection,
    concurrency: 5,
    limiter: { max: 20, duration: 1000 },
  }),
  new Worker<TimerJob>(QUEUE.timers, (job) => processTimer(job.data), { connection, concurrency: 5 }),
];

for (const w of workers) {
  w.on("failed", (job, err) => console.error(`[${w.name}] job ${job?.id} failed: ${err.message}`));
}
console.log(`FlowReach worker running: ${workers.map((w) => w.name).join(", ")}`);

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  await connection.quit();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
