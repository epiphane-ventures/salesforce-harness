// lightning/refresh stand-in.
import { notice } from 'harness/util';

export const REFRESH_COMPLETE = 'RefreshComplete';
export const REFRESH_COMPLETE_WITH_ERRORS = 'RefreshCompleteWithErrors';
export const REFRESH_ERROR = 'RefreshError';

export class RefreshEvent extends CustomEvent {
    constructor() {
        super('lightning__refresh', { bubbles: true, composed: true, detail: {} });
    }
}

const handlers = new Map(); // id -> { element, handler }
const containers = new Map(); // id -> { element, listener }
let seq = 0;

export function registerRefreshHandler(contextElement, handler) {
    seq += 1;
    handlers.set(seq, { element: contextElement, handler });
    return seq;
}

export function unregisterRefreshHandler(id) {
    handlers.delete(id);
}

export function registerRefreshContainer(contextElement, handler) {
    seq += 1;
    const target = contextElement && contextElement.template ? contextElement.template.host || contextElement : contextElement;
    const listener = (e) => {
        e.stopPropagation();
        if (typeof handler === 'function') handler(e);
    };
    if (target && target.addEventListener) target.addEventListener('lightning__refresh', listener);
    containers.set(seq, { target, listener });
    return seq;
}

export function unregisterRefreshContainer(id) {
    const c = containers.get(id);
    if (c && c.target && c.target.removeEventListener) c.target.removeEventListener('lightning__refresh', c.listener);
    containers.delete(id);
}

// Without a container, a RefreshEvent reaches the window: run every registered handler.
if (typeof window !== 'undefined' && !window.__harnessRefreshListener) {
    window.__harnessRefreshListener = true;
    window.addEventListener('lightning__refresh', () => {
        notice('Refresh requested (' + handlers.size + ' handler' + (handlers.size === 1 ? '' : 's') + ')');
        handlers.forEach(({ handler }) => {
            try { if (typeof handler === 'function') handler(); } catch (e) { console.error(e); }
        });
    });
}
