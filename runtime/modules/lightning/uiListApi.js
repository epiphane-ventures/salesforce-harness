// lightning/uiListApi stand-in: list views return a few sample records.
import { latency, delay, deepFreeze, fieldApiName, objectOf } from 'harness/util';
import { loadRecord, toRecordUi, objectName, defaultObject } from 'harness/formSupport';

export function sampleRecords(apiName, fields, count) {
    const names = (fields || []).map((f) => fieldApiName(f));
    const jobs = [];
    for (let i = 0; i < (count || 3); i++) jobs.push(loadRecord(apiName, null, i).then((r) => toRecordUi(r, apiName, names.length ? names : null)));
    return Promise.all(jobs);
}

export class getListUi {
    constructor(dataCallback) { this.dataCallback = dataCallback; }
    connect() {}
    disconnect() {}
    update(config) {
        const c = config || {};
        const apiName = objectName(c.objectApiName) || (c.fields && c.fields.length && objectOf(c.fields[0])) || defaultObject();
        sampleRecords(apiName, c.fields, c.pageSize ? Math.min(c.pageSize, 5) : 3)
            .then((recs) => delay(latency(), recs))
            .then((records) => {
                this.dataCallback({
                    data: deepFreeze({
                        info: { listReference: { objectApiName: apiName, listViewApiName: c.listViewApiName || 'AllRecords', id: c.listViewId || null }, label: 'All ' + apiName, displayColumns: [] },
                        records: { records, count: records.length, pageSize: c.pageSize || 50, currentPageToken: '0', nextPageToken: null },
                    }),
                    error: undefined,
                });
            });
    }
}

export const MRU = { fieldApiName: '__MRU', objectApiName: '' };
