// lightning/navigation stand-in: NavigationMixin and CurrentPageReference.
import { notice, post, query } from 'harness/util';

const Navigate = Symbol('Navigate');
const GenerateUrl = Symbol('GenerateUrl');

function urlFor(pageRef) {
    const r = pageRef || {};
    const a = r.attributes || {};
    let url;
    switch (r.type) {
        case 'standard__recordPage':
            url = '/lightning/r/' + (a.objectApiName || 'sObject') + '/' + (a.recordId || '') + '/' + (a.actionName || 'view');
            break;
        case 'standard__objectPage':
            url = '/lightning/o/' + (a.objectApiName || '') + '/' + (a.actionName || 'home');
            break;
        case 'standard__recordRelationshipPage':
            url = '/lightning/r/' + (a.objectApiName || 'sObject') + '/' + (a.recordId || '') + '/related/' + (a.relationshipApiName || '') + '/view';
            break;
        case 'standard__webPage':
            url = a.url || '';
            break;
        case 'standard__namedPage':
            url = '/lightning/page/' + (a.pageName || 'home');
            break;
        case 'standard__navItemPage':
            url = '/lightning/n/' + (a.apiName || '');
            break;
        case 'standard__component':
            url = '/lightning/cmp/' + (a.componentName || '');
            break;
        case 'comm__namedPage':
            url = '/s/' + String(a.name || 'Home').replace(/__c$/, '').toLowerCase();
            break;
        case 'standard__knowledgeArticlePage':
            url = '/lightning/articles/' + (a.urlName || '');
            break;
        default:
            url = '/' + (r.type || 'unknown');
    }
    const state = r.state || {};
    const qs = Object.keys(state).filter((k) => state[k] !== undefined && state[k] !== null)
        .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(state[k])).join('&');
    return qs ? url + (url.includes('?') ? '&' : '?') + qs : url;
}

export function NavigationMixin(Base) {
    return class extends Base {
        [Navigate](pageRef, replace) {
            const url = urlFor(pageRef);
            notice('Navigate: ' + url + (replace ? ' (replace)' : ''));
            post({ type: 'navigate', params: { pageReference: pageRef, replace: !!replace, url } });
        }
        [GenerateUrl](pageRef) {
            return Promise.resolve(urlFor(pageRef));
        }
    };
}
NavigationMixin.Navigate = Navigate;
NavigationMixin.GenerateUrl = GenerateUrl;

function currentPageRef() {
    const q = query();
    const state = {};
    Object.keys(q).forEach((k) => {
        if (/^c__/.test(k)) state[k] = q[k];
    });
    if (q.recordId) {
        return { type: 'standard__recordPage', attributes: { recordId: q.recordId, objectApiName: q.objectApiName || 'Account', actionName: 'view' }, state };
    }
    return { type: 'comm__namedPage', attributes: { name: 'Home', recordId: undefined, objectApiName: q.objectApiName, actionName: 'view' }, state };
}

// Wire adapter: @wire(CurrentPageReference) pageRef;
export class CurrentPageReference {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
    }
    connect() {}
    update() {
        this.dataCallback(currentPageRef());
    }
    disconnect() {}
}

export function getNavigationUrl(pageRef) {
    return urlFor(pageRef);
}
