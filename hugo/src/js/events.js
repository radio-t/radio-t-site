// Minimal pub/sub (was light-event-bus): publish(name, data) calls every subscriber.
const handlers = new Map();

export const Events = {
  subscribe(name, fn) {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name).add(fn);
    return {
      unsubscribe() {
        const set = handlers.get(name);
        if (!set) return;
        set.delete(fn);
        if (!set.size) handlers.delete(name);
      },
    };
  },
  publish(name, data) {
    handlers.get(name)?.forEach((fn) => fn(data));
  },
};
