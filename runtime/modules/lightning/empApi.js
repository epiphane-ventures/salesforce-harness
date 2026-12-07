// lightning/empApi stand-in: subscriptions succeed but no events arrive.
import { notice } from 'harness/util';

let seq = 0;

export function subscribe(channel, replayId, onMessageCallback) {
    seq += 1;
    notice('empApi subscribe: ' + channel);
    return Promise.resolve({ id: '_' + seq, channel, replayId, callback: onMessageCallback });
}

export function unsubscribe(subscription, callback) {
    const r = { success: true, subscription: subscription && subscription.channel };
    if (typeof callback === 'function') callback(r);
    return Promise.resolve(true);
}

// No streaming connection exists, so the error callback is never called.
export function onError() {}

export function setDebugFlag() {
    return Promise.resolve(true);
}

export function isEmpEnabled() {
    return Promise.resolve(true);
}
