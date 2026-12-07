// lightning/uiRelatedListApi stand-in.
import { latency, delay, deepFreeze, fieldApiName, objectOf } from 'harness/util';
import { loadObject } from 'harness/formSupport';
import { sampleRecords } from 'lightning/uiListApi';

// 'Contacts' -> 'Contact', 'Line_Items__r' -> 'Line_Item__c' (best guess).
function objectForList(relatedListId, fields) {
    const fromField = (fields || []).map(objectOf).find(Boolean);
    if (fromField) return fromField;
    const id = String(relatedListId || 'Contacts');
    if (/__r$/.test(id)) return id.replace(/s?__r$/, '__c');
    return id.replace(/ies$/, 'y').replace(/s$/, '');
}

class Adapter {
    constructor(dataCallback) { this.dataCallback = dataCallback; }
    connect() {}
    disconnect() {}
    update(config) {
        const p = this.load(config || {});
        if (!p) return;
        p.then((d) => delay(latency(), d)).then((data) => this.dataCallback({ data: deepFreeze(data), error: undefined }));
    }
}

export class getRelatedListRecords extends Adapter {
    load(c) {
        if (!c.parentRecordId || !c.relatedListId) return null;
        const apiName = objectForList(c.relatedListId, c.fields);
        const fields = (c.fields || []).concat(c.optionalFields || []).map((f) => fieldApiName(f));
        return sampleRecords(apiName, fields, Math.min(c.pageSize || 3, 5)).then((records) => ({
            records, count: records.length, listReference: { relatedListId: c.relatedListId, parentObjectApiName: null }, pageSize: c.pageSize || 50, currentPageToken: '0', nextPageToken: null,
        }));
    }
}

export class getRelatedListRecordsBatch extends Adapter {
    load(c) {
        const params = c.relatedListParameters || [];
        return Promise.all(params.map((p) => {
            const apiName = objectForList(p.relatedListId, p.fields);
            return sampleRecords(apiName, (p.fields || []).map((f) => fieldApiName(f)), 3)
                .then((records) => ({ statusCode: 200, result: { records, count: records.length, listReference: { relatedListId: p.relatedListId } } }));
        })).then((results) => ({ results }));
    }
}

export class getRelatedListInfo extends Adapter {
    load(c) {
        if (!c.relatedListId) return null;
        const apiName = objectForList(c.relatedListId);
        return loadObject(apiName).then((raw) => ({
            label: raw.label || apiName,
            listReference: { relatedListId: c.relatedListId },
            displayColumns: (raw.fields || []).slice(0, 4).map((f) => ({ fieldApiName: f.name, label: f.label })),
            objectApiNames: [apiName],
        }));
    }
}

export class getRelatedListCount extends Adapter {
    load(c) {
        if (!c.relatedListId) return null;
        return Promise.resolve({ count: 3, hasMore: false, listReference: { relatedListId: c.relatedListId } });
    }
}

export class getRelatedListsInfo extends Adapter {
    load(c) {
        return Promise.resolve({ relatedLists: [], parentObjectApiName: c.parentObjectApiName });
    }
}
