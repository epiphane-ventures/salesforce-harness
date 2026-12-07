// lightning/messageService stand-in: in-memory Lightning Message Service.
export const APPLICATION_SCOPE = 'APPLICATION_SCOPE';

const subs = new Map(); // channel name -> Set of subscriptions
let seq = 0;

function channelName(channel) {
    if (!channel) return '';
    return typeof channel === 'object' ? String(channel.channel || channel.name || '') : String(channel);
}

export function createMessageContext() {
    seq += 1;
    return { id: 'ctx-' + seq, released: false };
}

export function releaseMessageContext(context) {
    if (!context) return;
    context.released = true;
    subs.forEach((set) => set.forEach((s) => { if (s.context === context) set.delete(s); }));
}

export function publish(context, channel, message) {
    const set = subs.get(channelName(channel));
    if (!set) return;
    Array.from(set).forEach((s) => {
        // Delivered asynchronously, like the platform.
        Promise.resolve().then(() => {
            if (set.has(s)) {
                try { s.listener(message); } catch (e) { console.error(e); }
            }
        });
    });
}

export function subscribe(context, channel, listener, options) {
    const name = channelName(channel);
    if (!subs.has(name)) subs.set(name, new Set());
    seq += 1;
    const s = { id: seq, channel: name, context, listener, scope: options && options.scope };
    subs.get(name).add(s);
    return s;
}

export function unsubscribe(subscription) {
    if (!subscription) return;
    const set = subs.get(subscription.channel);
    if (set) set.delete(subscription);
}

// Wire adapter: @wire(MessageContext) messageContext;
export class MessageContext {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
        this.context = null;
    }
    connect() {
        if (!this.context) this.context = createMessageContext();
        this.dataCallback(this.context);
    }
    update() {
        if (!this.context) this.context = createMessageContext();
        this.dataCallback(this.context);
    }
    disconnect() {
        releaseMessageContext(this.context);
        this.context = null;
    }
}
