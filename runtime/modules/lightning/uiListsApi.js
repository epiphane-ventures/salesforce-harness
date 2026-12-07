// lightning/uiListsApi stand-in.
import { latency, delay, deepFreeze, fieldApiName } from 'harness/util';
import { loadObject, objectName, defaultObject } from 'harness/formSupport';
import { sampleRecords } from 'lightning/uiListApi';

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

export class getListInfoByName extends Adapter {
    load(c) {
        const apiName = objectName(c.objectApiName) || defaultObject();
        return loadObject(apiName).then((raw) => ({
            label: 'All ' + (raw.label || apiName),
            listReference: { objectApiName: apiName, listViewApiName: c.listViewApiName || 'All', id: null },
            displayColumns: (raw.fields || []).slice(0, 5).map((f) => ({ fieldApiName: f.name, label: f.label, sortable: true })),
            orderedByInfo: [],
            filteredByInfo: [],
        }));
    }
}

export class getListInfosByName extends Adapter {
    load(c) {
        const names = c.names || [];
        return Promise.resolve({ results: names.map((n) => ({ statusCode: 200, result: { listReference: { listViewApiName: n } } })) });
    }
}

export class getListRecordsByName extends Adapter {
    load(c) {
        const apiName = objectName(c.objectApiName) || defaultObject();
        const fields = (c.fields || []).concat(c.optionalFields || []).map((f) => fieldApiName(f));
        return sampleRecords(apiName, fields, Math.min(c.pageSize || 3, 5)).then((records) => ({
            records, count: records.length, pageSize: c.pageSize || 50, currentPageToken: '0', nextPageToken: null, listReference: { objectApiName: apiName, listViewApiName: c.listViewApiName },
        }));
    }
}

export class getListInfosByObjectName extends Adapter {
    load(c) {
        const apiName = objectName(c.objectApiName) || defaultObject();
        return Promise.resolve({ lists: [{ apiName: 'All', label: 'All ' + apiName, id: null }], count: 1 });
    }
}
