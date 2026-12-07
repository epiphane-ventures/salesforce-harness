import { LightningElement, api } from 'lwc';
import { fieldApiName } from 'harness/util';
import { loadObject, objectName } from 'harness/formSupport';

const SYSTEM = /^(Id|CreatedDate|LastModifiedDate|CreatedById|LastModifiedById|SystemModstamp|IsDeleted)$/;

// lightning-record-form: builds a record edit/view form from a field list or layout type.
export default class RecordForm extends LightningElement {
    @api recordId;
    @api recordTypeId;
    @api density;
    @api layoutType;
    @api columns = 1;
    @api fields;
    _objectApiName;
    _mode;
    editing = false;
    objectFields = [];

    @api
    get objectApiName() {
        return this._objectApiName;
    }
    set objectApiName(v) {
        this._objectApiName = v;
        this.loadFields();
    }
    @api
    get mode() {
        return this._mode;
    }
    set mode(v) {
        this._mode = v;
        this.editing = v === 'edit' || (!v && !this.recordId);
    }

    connectedCallback() {
        if (this._mode === undefined) this.editing = !this.recordId;
        this.loadFields();
    }

    loadFields() {
        const name = objectName(this._objectApiName);
        if (!name) return;
        loadObject(name).then((raw) => {
            this.objectFields = (raw.fields || []).map((f) => f.name).filter((n) => !SYSTEM.test(n));
        });
    }

    get objName() {
        return objectName(this._objectApiName);
    }
    get fieldItems() {
        let names = (Array.isArray(this.fields) ? this.fields : this.fields ? [this.fields] : []).map((f) => fieldApiName(f));
        if (!names.length) names = this.layoutType === 'Compact' ? this.objectFields.slice(0, 4) : this.objectFields.slice(0, 20);
        const cols = Math.max(1, Math.min(12, +this.columns || 1));
        const size = Math.floor(12 / cols);
        return names.map((n, i) => ({ key: n + '-' + i, name: n, cls: 'slds-col slds-size_1-of-1 slds-medium-size_' + size + '-of-12' }));
    }
    get isEdit() {
        return this.editing && this._mode !== 'readonly';
    }
    get canEdit() {
        return this._mode !== 'readonly';
    }

    startEdit() {
        this.editing = true;
    }
    handleSubmit(e) {
        e.stopPropagation();
        const ev = new CustomEvent('submit', { detail: e.detail, cancelable: true });
        this.dispatchEvent(ev);
        if (ev.defaultPrevented) e.preventDefault();
    }
    handleSuccess(e) {
        e.stopPropagation();
        if (this._mode !== 'edit') this.editing = false;
        this.dispatchEvent(new CustomEvent('success', { detail: e.detail }));
    }
    handleError(e) {
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('error', { detail: e.detail }));
    }
    handleLoad(e) {
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('load', { detail: e.detail }));
    }
    handleCancel() {
        this.template.querySelectorAll('lightning-input-field').forEach((f) => f.reset());
        if (this._mode !== 'edit' && this.recordId) this.editing = false;
        this.dispatchEvent(new CustomEvent('cancel'));
    }
    @api submit(fields) {
        const form = this.template.querySelector('lightning-record-edit-form');
        if (form) form.submit(fields);
    }
}
