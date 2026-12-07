// lightning/uiRecordApi stand-in backed by harness sample records.
import { notice, latency, delay, deepFreeze, fieldApiName, objectOf } from 'harness/util';
import { loadRecord, toRecordUi, uiValue, fakeId, defaultObject, clearRecordCache, readValue } from 'harness/formSupport';

const active = new Set(); // live getRecord adapters, for notify/refresh

function list(v) {
    if (v === undefined || v === null) return [];
    return Array.isArray(v) ? v : [v];
}

function objectFromFields(fields) {
    for (const f of fields) {
        const o = objectOf(f);
        if (o) return o;
    }
    return '';
}

// Load one record as a UI API record. fields: Field refs; layout => all fields.
function fetchUiRecord(recordId, fields, optionalFields, layoutTypes, objectHint) {
    const all = list(fields).concat(list(optionalFields));
    const apiName = objectHint || objectFromFields(all) || defaultObject();
    const names = layoutTypes && list(layoutTypes).length ? null : all.map((f) => fieldApiName(f));
    return loadRecord(apiName, recordId).then((rec) => toRecordUi(rec, apiName, names && names.length ? names : null));
}

export class getRecord {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
        this.config = null;
        this.seq = 0;
    }
    connect() { active.add(this); }
    disconnect() { active.delete(this); }
    update(config) {
        this.config = config || {};
        if (!this.config.recordId) return;
        this.fetch();
    }
    fetch() {
        const c = this.config;
        const my = ++this.seq;
        return fetchUiRecord(c.recordId, c.fields, c.optionalFields, c.layoutTypes)
            .then((rec) => delay(latency(), rec))
            .then(
                (data) => { if (my === this.seq) this.dataCallback({ data: deepFreeze(data), error: undefined }); },
                (e) => { if (my === this.seq) this.dataCallback({ data: undefined, error: { body: { message: String(e) }, status: 500 } }); },
            );
    }
}

export class getRecordUi {
    constructor(dataCallback) { this.dataCallback = dataCallback; }
    connect() {}
    disconnect() {}
    update(config) {
        const ids = list(config && config.recordIds);
        if (!ids.length) return;
        Promise.all(ids.map((id) => fetchUiRecord(id, [], [], ['Full']))).then((recs) => {
            const records = {};
            recs.forEach((r, i) => { records[ids[i]] = r; });
            this.dataCallback({ data: deepFreeze({ records, layouts: {}, objectInfos: {} }), error: undefined });
        });
    }
}

// getRecords: { records: [{ recordIds: [...], fields: [...], optionalFields: [...] }] }
export class getRecords {
    constructor(dataCallback) { this.dataCallback = dataCallback; }
    connect() {}
    disconnect() {}
    update(config) {
        const groups = list(config && config.records);
        if (!groups.length) return;
        const jobs = [];
        groups.forEach((g) => list(g.recordIds).forEach((id) => jobs.push(fetchUiRecord(id, g.fields, g.optionalFields))));
        Promise.all(jobs).then((recs) => {
            this.dataCallback({ data: deepFreeze({ results: recs.map((r) => ({ statusCode: 200, result: r })) }), error: undefined });
        });
    }
}

export function getFieldValue(record, field) {
    return uiValue(record, field, false);
}

export function getFieldDisplayValue(record, field) {
    return uiValue(record, field, true);
}

function flatFields(fields) {
    const out = {};
    Object.keys(fields || {}).forEach((k) => {
        const v = fields[k];
        out[k] = { value: v === undefined ? null : v, displayValue: null };
    });
    return out;
}

export function createRecord(recordInput) {
    const ri = recordInput || {};
    const apiName = ri.apiName || defaultObject();
    const id = fakeId(apiName);
    return delay(200).then(() => {
        notice('createRecord ' + apiName + ' -> ' + id);
        const fields = flatFields(Object.assign({}, ri.fields, { Id: id }));
        return { apiName, id, fields, recordTypeId: null, childRelationships: {} };
    });
}

export function updateRecord(recordInput) {
    const ri = recordInput || {};
    const f = ri.fields || {};
    const id = f.Id || f.id;
    return delay(200).then(() => {
        notice('updateRecord ' + (id || '(no Id)') + ': ' + Object.keys(f).filter((k) => k !== 'Id').join(', '));
        clearRecordCache();
        return { apiName: ri.apiName || defaultObject(), id, fields: flatFields(f), recordTypeId: null, childRelationships: {} };
    });
}

export function deleteRecord(recordId) {
    return delay(200).then(() => {
        notice('deleteRecord ' + recordId);
        return undefined;
    });
}

// Re-run active getRecord wires for the given record ids.
function refreshIds(items) {
    const ids = new Set(list(items).map((x) => (x && typeof x === 'object' ? x.recordId : x)));
    const jobs = [];
    active.forEach((a) => {
        if (a.config && (ids.size === 0 || ids.has(a.config.recordId))) jobs.push(a.fetch());
    });
    return Promise.all(jobs).then(() => undefined);
}

export function getRecordNotifyChange(recordIds) {
    return refreshIds(recordIds);
}

export function notifyRecordUpdateAvailable(recordIds) {
    return refreshIds(recordIds);
}

function editableValues(record, objectInfo, forUpdate) {
    const out = {};
    const fields = (record && record.fields) || {};
    const infos = (objectInfo && objectInfo.fields) || null;
    Object.keys(fields).forEach((k) => {
        const v = fields[k] && fields[k].value;
        if (v && typeof v === 'object') return; // skip relationship values
        if (infos && infos[k] && !(forUpdate ? infos[k].updateable : infos[k].createable)) return;
        if (k === 'Id' && !forUpdate) return;
        out[k] = v;
    });
    return out;
}

export function generateRecordInputForCreate(record, objectInfo) {
    return { apiName: (record && record.apiName) || (objectInfo && objectInfo.apiName), fields: editableValues(record, objectInfo, false) };
}

export function generateRecordInputForUpdate(record, objectInfo) {
    const fields = editableValues(record, objectInfo, true);
    fields.Id = record && record.id;
    return { fields };
}

export function createRecordInputFilteredByEditedFields(recordInput, originalRecord) {
    const fields = {};
    const src = (recordInput && recordInput.fields) || {};
    Object.keys(src).forEach((k) => {
        const orig = originalRecord && originalRecord.fields && originalRecord.fields[k];
        if (k === 'Id' || !orig || orig.value !== src[k]) fields[k] = src[k];
    });
    return Object.assign({}, recordInput, { fields });
}

export function getRecordInput() {
    return { fields: {} };
}

// Exposed for record forms in the harness.
export { readValue };
