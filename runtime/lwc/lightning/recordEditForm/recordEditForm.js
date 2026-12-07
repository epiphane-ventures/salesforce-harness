import { LightningElement, api } from 'lwc';
import { FormController } from 'harness/recordForm';

// lightning-record-edit-form: loads sample metadata/record and feeds slotted input fields.
export default class RecordEditForm extends LightningElement {
    @api recordTypeId;
    @api density;
    @api formClass;
    @api layoutType;
    _objectApiName;
    _recordId;

    @api
    get objectApiName() {
        return this._objectApiName;
    }
    set objectApiName(v) {
        this._objectApiName = v;
        if (this.connected) this.ctl.load();
    }
    @api
    get recordId() {
        return this._recordId;
    }
    set recordId(v) {
        this._recordId = v;
        if (this.connected) this.ctl.load();
    }

    constructor() {
        super();
        this.ctl = new FormController(this, 'edit');
    }
    connectedCallback() {
        this.connected = true;
        this.ctl.load();
    }
    disconnectedCallback() {
        this.connected = false;
    }

    @api submit(fields) {
        return this.ctl.save(fields);
    }

    preventNative(e) {
        e.preventDefault();
    }
}
