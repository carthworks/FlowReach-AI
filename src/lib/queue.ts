import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env } from "./env";

export const QUEUE = { inbound: "fr-inbound", outbound: "fr-outbound", timers: "fr-timers" } as const;

let connection: IORedis | undefined;
export function redis(): IORedis {
  connection ??= new IORedis(env.redisUrl(), { maxRetriesPerRequest: null });
  return connection;
}

const queues = new Map<string, Queue>();
export function queue(name: string): Queue {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: redis(),
      defaultJobOptions: { attempts: 5, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: 1000, removeOnFail: 5000 },
    });
    queues.set(name, q);
  }
  return q;
}

export interface InboundJob {
  phoneNumberId: string;
  message: import("@/whatsapp/webhook").InboundMessage;
}
export interface OutboundJob {
  messageId: string;
}
export interface TimerJob {
  leadId: string;
  stepId: string;
}

export const timerJobId = (leadId: string, stepId: string) => `timer-${leadId}-${stepId}`;
