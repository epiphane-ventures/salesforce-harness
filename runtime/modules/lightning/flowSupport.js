// lightning/flowSupport stand-in.
import { notice } from 'harness/util';

function opts(detail) {
    return { bubbles: true, composed: true, cancelable: true, detail };
}

export class FlowAttributeChangeEvent extends CustomEvent {
    constructor(attributeName, attributeValue) {
        super('flowattributechange', opts({ attributeName, attributeValue }));
    }
}
export class FlowNavigationNextEvent extends CustomEvent {
    constructor() { super('flownavigationnext', opts({ action: 'NEXT' })); }
}
export class FlowNavigationBackEvent extends CustomEvent {
    constructor() { super('flownavigationback', opts({ action: 'BACK' })); }
}
export class FlowNavigationFinishEvent extends CustomEvent {
    constructor() { super('flownavigationfinish', opts({ action: 'FINISH' })); }
}
export class FlowNavigationPauseEvent extends CustomEvent {
    constructor() { super('flownavigationpause', opts({ action: 'PAUSE' })); }
}

// Show flow events in the viewer since there is no flow runtime here.
if (typeof window !== 'undefined' && !window.__harnessFlowListener) {
    window.__harnessFlowListener = true;
    window.addEventListener('flowattributechange', (e) => notice('Flow attribute ' + e.detail.attributeName + ' = ' + JSON.stringify(e.detail.attributeValue)));
    ['next', 'back', 'finish', 'pause'].forEach((n) => window.addEventListener('flownavigation' + n, () => notice('Flow navigation: ' + n.toUpperCase())));
}
