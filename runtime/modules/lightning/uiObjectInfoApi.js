// lightning/uiObjectInfoApi stand-in backed by harness object descriptions.
import { latency, delay, deepFreeze, fieldApiName, objectOf } from 'harness/util';
import { loadObject, toObjectInfo, findField, picklistValues, objectName, defaultObject, MASTER_RT } from 'harness/formSupport';

// Base adapter: subclasses implement load(config) -> Promise<data> (or null to skip).
class Adapter {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
        this.seq = 0;
    }
    connect() {}
    disconnect() {}
    update(config) {
        const p = this.load(config || {});
        if (!p) return;
        const my = ++this.seq;
        p.then((d) => delay(latency(), d)).then(
            (data) => { if (my === this.seq) this.dataCallback({ data: deepFreeze(data), error: undefined }); },
            (e) => { if (my === this.seq) this.dataCallback({ data: undefined, error: { body: { message: String(e) }, status: 500 } }); },
        );
    }
}

export class getObjectInfo extends Adapter {
    load(config) {
        const name = objectName(config.objectApiName);
        if (!name) return null;
        return loadObject(name).then(toObjectInfo);
    }
}

export class getObjectInfos extends Adapter {
    load(config) {
        const names = (config.objectApiNames || []).map(objectName).filter(Boolean);
        if (!names.length) return null;
        return Promise.all(names.map((n) => loadObject(n).then(toObjectInfo)))
            .then((infos) => ({ results: infos.map((r) => ({ statusCode: 200, result: r })) }));
    }
}

function picklistFor(raw, field) {
    const f = findField(raw, field);
    return { values: picklistValues(f), defaultValue: null, controllerValues: {}, eTag: '', url: '' };
}

export class getPicklistValues extends Adapter {
    load(config) {
        const field = config.fieldApiName;
        if (!field || config.recordTypeId === undefined) return null;
        const obj = objectOf(field) || defaultObject();
        return loadObject(obj).then((raw) => picklistFor(raw, fieldApiName(field)));
    }
}

export class getPicklistValuesByRecordType extends Adapter {
    load(config) {
        const name = objectName(config.objectApiName);
        if (!name || config.recordTypeId === undefined) return null;
        return loadObject(name).then((raw) => {
            const picklistFieldValues = {};
            (raw.fields || []).forEach((f) => {
                if (/picklist/i.test(f.type)) picklistFieldValues[f.name] = picklistFor(raw, f.name);
            });
            return { picklistFieldValues, eTag: '' };
        });
    }
}

export { MASTER_RT as MASTER_RECORD_TYPE_ID };
