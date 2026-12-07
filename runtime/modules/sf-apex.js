// Apex stand-in for LWC: imperative calls, @wire adapters, refreshApex and getSObjectValue.
// Calls go to the harness server (/api/apex), which answers with saved or generated sample data.
import { post, latency, delay, deepFreeze } from 'harness/util';

// Emitted wire value -> adapter instance, for refreshApex.
const producers = new WeakMap();

function toError(res) {
    const errs = (res && res.error) || [];
    const list = Array.isArray(errs) ? errs : [errs];
    const message = list.map((e) => (e && e.message) || String(e)).join('\n') || 'Apex call failed (' + ((res && res.state) || 'ERROR') + ')';
    return { body: { message }, status: 500, statusText: 'Server Error', ok: false };
}

function callServer(cls, method, params) {
    const started = Date.now();
    const p = params && typeof params === 'object' ? params : {};
    return fetch('/api/apex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cls, method, params: p }),
    })
        .then((r) => r.json())
        .catch((e) => ({ state: 'INCOMPLETE', error: [{ message: String(e) }] }))
        .then((res) => delay(Math.max(0, latency() - (Date.now() - started)), res))
        .then((res) => {
            const state = res.state || 'SUCCESS';
            post({ type: 'apex', cls, method, params: p, state, origin: res.source, note: res.note || '', component: 'lwc' });
            if (state === 'SUCCESS') return res.returnValue === undefined ? null : res.returnValue;
            throw toError(res);
        });
}

export function makeApex(cls, method) {
    const fn = function (params) {
        return callServer(cls, method, params);
    };

    // Wire adapter: the engine uses fn.adapter when the function is passed to @wire.
    fn.adapter = class ApexWireAdapter {
        constructor(dataCallback) {
            this.dataCallback = dataCallback;
            this.config = undefined;
            this.connected = false;
            this.seq = 0;
        }
        connect() {
            this.connected = true;
        }
        disconnect() {
            this.connected = false;
        }
        update(config) {
            this.config = config || {};
            // Like the platform: no call while a reactive parameter is still undefined.
            if (Object.keys(this.config).some((k) => this.config[k] === undefined)) return;
            this.fetch();
        }
        fetch() {
            const my = ++this.seq;
            return callServer(cls, method, this.config).then(
                (data) => this.emit(my, { data: deepFreeze(data), error: undefined }),
                (error) => this.emit(my, { data: undefined, error }),
            );
        }
        emit(my, value) {
            if (my !== this.seq) return;
            producers.set(value, this);
            this.dataCallback(value);
        }
    };
    fn.apexClass = cls;
    fn.apexMethod = method;
    return fn;
}

// Re-runs the wire that produced `wiredValue` (the object handed to the wired property/function).
export function refreshApex(wiredValue) {
    const adapter = wiredValue && producers.get(wiredValue);
    if (!adapter || !adapter.config) return Promise.resolve(undefined);
    return adapter.fetch().then(() => undefined);
}

// getSObjectValue(record, 'Account.Name' | { fieldApiName: 'Name' }) — supports relationship paths.
export function getSObjectValue(sobj, field) {
    if (!sobj || !field) return undefined;
    let path = typeof field === 'object' ? String(field.fieldApiName || '') : String(field);
    let parts = path.split('.');
    if (typeof field !== 'object' && parts.length > 1 && !(parts[0] in sobj)) parts = parts.slice(1);
    let cur = sobj;
    for (const p of parts) {
        if (cur === null || cur === undefined) return undefined;
        cur = cur[p];
    }
    return cur;
}
