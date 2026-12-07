// Object metadata and sample records for record forms and the uiRecordApi/uiObjectInfoApi adapters.
import { fieldApiName, query } from 'harness/util';

const objectCache = new Map();
const recordCache = new Map();

export const MASTER_RT = '012000000000000AAA';

const PREFIX = {
    account: '001', contact: '003', opportunity: '006', lead: '00Q', case: '500', user: '005', task: '00T',
    event: '00U', order: '801', orderitem: '802', product2: '01t', asset: '02i', workorder: '0WO',
    contentdocument: '069', contentversion: '068', campaign: '701', pricebook2: '01s', quote: '0Q0',
};

export function keyPrefix(objectApiName) {
    return PREFIX[String(objectApiName || '').toLowerCase()] || 'a00';
}

let idSeq = 100;
export function fakeId(objectApiName) {
    idSeq += 1;
    const n = String(idSeq).padStart(12, '0');
    return keyPrefix(objectApiName) + n + 'AAA';
}

export function defaultObject() {
    return query().objectApiName || 'Account';
}

export function objectName(o) {
    if (!o) return '';
    if (typeof o === 'object') return o.objectApiName || '';
    return String(o);
}

// Raw object description: { name, label, fields: [{ name, type, label, values, required, referenceTo }] }
export function loadObject(name) {
    const key = String(name || 'Account').toLowerCase();
    if (!objectCache.has(key)) {
        objectCache.set(key, fetch('/api/object?name=' + encodeURIComponent(name || 'Account'))
            .then((r) => r.json())
            .catch(() => ({ name, label: name, fields: [] })));
    }
    return objectCache.get(key);
}

// Flat sample record: { Id, Name, ... }. A given recordId is stamped onto it.
export function loadRecord(name, recordId, index) {
    const key = String(name).toLowerCase() + '|' + (recordId || '') + '|' + (index || 0);
    if (!recordCache.has(key)) {
        let url = '/api/record?object=' + encodeURIComponent(name || 'Account');
        if (index) url += '&i=' + index;
        recordCache.set(key, fetch(url)
            .then((r) => r.json())
            .then((rec) => {
                rec = rec || {};
                if (recordId) rec.Id = recordId;
                return rec;
            })
            .catch(() => ({ Id: recordId || null })));
    }
    return recordCache.get(key).then((r) => Object.assign({}, r));
}

export function clearRecordCache() {
    recordCache.clear();
}

// Case-insensitive lookup of a field in a raw object description.
export function findField(rawObject, name) {
    const n = String(fieldApiName(name)).toLowerCase();
    return ((rawObject && rawObject.fields) || []).find((f) => String(f.name).toLowerCase() === n) || null;
}

// Case-insensitive property read on a flat record.
export function readValue(rec, name) {
    if (!rec) return undefined;
    const n = fieldApiName(name);
    if (n in rec) return rec[n];
    const lower = n.toLowerCase();
    const k = Object.keys(rec).find((x) => x.toLowerCase() === lower);
    return k ? rec[k] : undefined;
}

// Metadata field type -> UI API dataType.
export function dataType(metaType) {
    const t = String(metaType || 'Text').toLowerCase();
    const map = {
        text: 'String', autonumber: 'String', encryptedtext: 'EncryptedString', textarea: 'TextArea',
        longtextarea: 'TextArea', html: 'TextArea', picklist: 'Picklist', multiselectpicklist: 'MultiPicklist',
        checkbox: 'Boolean', currency: 'Currency', number: 'Double', percent: 'Percent', date: 'Date',
        datetime: 'DateTime', time: 'Time', email: 'Email', phone: 'Phone', url: 'Url', lookup: 'Reference',
        masterdetail: 'Reference', id: 'Id', location: 'Location', formula: 'String', summary: 'Double',
    };
    return map[t] || 'String';
}

export function toFieldInfo(f) {
    const type = dataType(f.type);
    return {
        apiName: f.name,
        label: f.label || f.name,
        dataType: type,
        extraTypeInfo: String(f.type).toLowerCase() === 'html' ? 'RichTextArea' : null,
        required: !!f.required,
        updateable: !/^(Id|CreatedDate|LastModifiedDate|CreatedById|LastModifiedById)$/.test(f.name) && String(f.type).toLowerCase() !== 'autonumber',
        createable: true,
        calculated: String(f.type).toLowerCase() === 'formula',
        reference: type === 'Reference',
        referenceToInfos: f.referenceTo ? [{ apiName: f.referenceTo, nameFields: ['Name'] }] : [],
        relationshipName: type === 'Reference' ? String(f.name).replace(/Id$/, '').replace(/__c$/, '__r') : null,
        length: 255,
        precision: 18,
        scale: 2,
        nameField: f.name === 'Name',
        htmlFormatted: String(f.type).toLowerCase() === 'html',
    };
}

export function picklistValues(f) {
    let vals = (f && f.values) || [];
    if (!vals.length) vals = [1, 2, 3].map((i) => ({ value: 'Option ' + i, label: 'Option ' + i }));
    return vals.map((v) => ({ label: v.label || v.value, value: v.value, attributes: null, validFor: [] }));
}

// Raw object description -> UI API ObjectInfo.
export function toObjectInfo(raw) {
    const fields = {};
    for (const f of (raw && raw.fields) || []) fields[f.name] = toFieldInfo(f);
    const apiName = (raw && raw.name) || 'Account';
    const label = (raw && raw.label) || apiName;
    return {
        apiName,
        label,
        labelPlural: /s$/.test(label) ? label : label + 's',
        keyPrefix: keyPrefix(apiName),
        fields,
        recordTypeInfos: {
            [MASTER_RT]: { recordTypeId: MASTER_RT, name: 'Master', master: true, available: true, defaultRecordTypeMapping: true },
        },
        defaultRecordTypeId: MASTER_RT,
        createable: true, updateable: true, deletable: true, queryable: true, searchable: true,
        childRelationships: [],
        dependentFields: {},
        nameFields: ['Name'],
        themeInfo: null,
    };
}

function uiField(value) {
    return { value: value === undefined ? null : value, displayValue: null };
}

// Flat record -> UI API record. `fields` (API names, may include paths like Owner.Name) limits the output.
export function toRecordUi(rec, apiName, fields) {
    const out = { apiName, id: rec.Id || null, fields: {}, recordTypeId: null, childRelationships: {}, lastModifiedById: null, lastModifiedDate: null, systemModstamp: null, eTag: '' };
    const names = fields && fields.length ? fields : Object.keys(rec).filter((k) => k !== 'attributes');
    for (const name of names) {
        const parts = String(name).split('.');
        if (parts.length === 1) {
            out.fields[parts[0]] = uiField(readValue(rec, parts[0]));
            continue;
        }
        // Relationship path: build a nested record value.
        let level = out.fields;
        for (let i = 0; i < parts.length - 1; i++) {
            const rel = parts[i];
            if (!level[rel] || !level[rel].value) {
                level[rel] = { value: { apiName: rel.replace(/__r$/, '__c'), id: null, fields: {}, recordTypeId: null, childRelationships: {} }, displayValue: null };
            }
            level = level[rel].value.fields;
        }
        const leaf = parts[parts.length - 1];
        // Follow nested sample objects (e.g. rec.Owner.Name) when the sample has them.
        let nested = rec;
        for (const p of parts) nested = nested && typeof nested === 'object' ? readValue(nested, p) : undefined;
        level[leaf] = uiField(nested !== undefined && nested !== null ? nested : sampleFor(leaf));
    }
    return out;
}

function sampleFor(leaf) {
    if (/^Id$/i.test(leaf)) return fakeId('Account');
    if (/name$/i.test(leaf)) return 'Sample Name';
    if (/email/i.test(leaf)) return 'sample@example.com';
    return 'Sample ' + leaf;
}

// Reads `Obj.Field.Path` or {fieldApiName} from a UI API record.
export function uiValue(record, field, display) {
    if (!record || !record.fields) return undefined;
    let path = typeof field === 'object' && field ? String(field.fieldApiName || '') : String(field || '');
    let parts = path.split('.');
    if (typeof field !== 'object' && parts.length > 1 && (!record.apiName || parts[0].toLowerCase() === String(record.apiName).toLowerCase())) parts = parts.slice(1);
    else if (typeof field !== 'object' && parts.length > 1 && !(parts[0] in record.fields)) parts = parts.slice(1);
    let cur = record;
    for (let i = 0; i < parts.length; i++) {
        if (!cur || !cur.fields) return undefined;
        const f = cur.fields[parts[i]];
        if (!f) return undefined;
        if (i === parts.length - 1) return display ? (f.displayValue !== null && f.displayValue !== undefined ? f.displayValue : f.value) : f.value;
        cur = f.value;
    }
    return undefined;
}
