import { EventEmitter } from "node:events";

class InboxEventEmitter extends EventEmitter {}

declare global {
  // eslint-disable-next-line no-var
  var __inboxEvents: InboxEventEmitter | undefined;
}

export const inboxEvents: InboxEventEmitter = globalThis.__inboxEvents ?? new InboxEventEmitter();
inboxEvents.setMaxListeners(250);

if (process.env.NODE_ENV !== "production") {
  globalThis.__inboxEvents = inboxEvents;
}
