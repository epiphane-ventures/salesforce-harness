// Shared logic for lightning-record-edit-form / lightning-record-view-form.
// Fields and messages inside the form announce themselves with bubbling, composed events
// ('harness_registerfield', 'harness_registermessages'); buttons send 'harness_submit' / 'harness_reset'.
import { notice, delay, latency, fieldApiName, splitLabel } from 'harness/util';
import { loadObject, loadRecord, findField, readValue, toObjectInfo, toRecordUi, toFieldInfo, picklistValues, fakeId, objectName } from 'harness/formSupport';

export class FormController {
    constructor(cmp, mode) {
        this.cmp = cmp;
        this.mode = mode;
        this.fields = [];
        this.messages = [];
        this.raw = null;
        this.record = null;
        this.loaded = false;
        this.loadSeq = 0;

        cmp.addEventListener('harness_registerfield', (e) => {
            e.stopPropagation();
            const reg = e.detail;
            reg.handled = true;
            this.fields.push(reg);
            reg.unregister = () => { this.fields = this.fields.filter((f) => f !== reg); };
            if (this.loaded) this.notifyField(reg);
        });
        cmp.addEventListener('harness_registermessages', (e) => {
            e.stopPropagation();
            const reg = e.detail;
            this.messages.push(reg);
            reg.unregister = () => { this.messages = this.messages.filter((m) => m !== reg); };
        });
        if (mode === 'edit') {
            cmp.addEventListener('harness_submit', (e) => {
                e.stopPropagation();
                this.requestSubmit();
            });
            cmp.addEventListener('harness_reset', (e) => {
                e.stopPropagation();
                this.reset();
            });
        }
    }

    get objectApiName() {
        return objectName(this.cmp.objectApiName) || 'Account';
    }

    load() {
        const name = this.objectApiName;
        const id = this.cmp.recordId;
        const my = ++this.loadSeq;
        return Promise.all([loadObject(name), id ? loadRecord(name, id) : Promise.resolve(null)])
            .then(([raw, rec]) => delay(latency(), [raw, rec]))
            .then(([raw, rec]) => {
                if (my !== this.loadSeq) return;
                this.raw = raw;
                this.record = rec;
                this.loaded = true;
                this.fields.forEach((f) => this.notifyField(f));
                const objectInfo = toObjectInfo(raw);
                const detail = { objectInfos: { [name]: objectInfo }, picklistValues: {} };
                if (rec) {
                    const ui = toRecordUi(rec, name);
                    detail.record = ui;
                    detail.records = { [rec.Id]: ui };
                }
                this.cmp.dispatchEvent(new CustomEvent('load', { detail }));
            });
    }

    fieldInfo(name) {
        const f = findField(this.raw, name) || { name: fieldApiName(name), type: 'Text', label: splitLabel(fieldApiName(name)) };
        return Object.assign(toFieldInfo(f), { type: f.type, values: picklistValues(f), referenceTo: f.referenceTo || '' });
    }

    notifyField(reg) {
        const name = fieldApiName(reg.fieldName);
        const value = this.record ? readValue(this.record, name) : undefined;
        reg.callback({ fieldInfo: this.fieldInfo(name), value: value === undefined ? null : value, mode: this.mode, objectApiName: this.objectApiName });
    }

    collect() {
        const out = {};
        this.fields.filter((f) => f.kind === 'input').forEach((f) => {
            out[fieldApiName(f.fieldName)] = f.getValue();
        });
        return out;
    }

    setErrors(list) {
        this.messages.forEach((m) => m.setErrors(list));
    }

    requestSubmit() {
        const inputs = this.fields.filter((f) => f.kind === 'input');
        const valid = inputs.map((f) => (f.reportValidity ? f.reportValidity() : true)).every(Boolean);
        if (!valid) return;
        const fields = this.collect();
        const ev = new CustomEvent('submit', { detail: { fields }, cancelable: true });
        this.cmp.dispatchEvent(ev);
        if (!ev.defaultPrevented) this.save(fields);
    }

    // Fake save: echoes the values back as a record with an id.
    save(fields) {
        const values = fields || this.collect();
        const name = this.objectApiName;
        const id = this.cmp.recordId || fakeId(name);
        this.setErrors([]);
        return delay(latency() + 150).then(() => {
            const uiFields = {};
            Object.keys(values).forEach((k) => {
                uiFields[k] = { value: values[k] === undefined ? null : values[k], displayValue: null };
            });
            uiFields.Id = { value: id, displayValue: null };
            this.record = Object.assign({}, this.record || {}, values, { Id: id });
            notice((this.cmp.recordId ? 'Saved ' : 'Created ') + name + ' ' + id);
            this.cmp.dispatchEvent(new CustomEvent('success', { detail: { id, apiName: name, fields: uiFields, recordTypeId: null, childRelationships: {} } }));
        });
    }

    reset() {
        this.fields.filter((f) => f.kind === 'input' && f.reset).forEach((f) => f.reset());
    }
}
