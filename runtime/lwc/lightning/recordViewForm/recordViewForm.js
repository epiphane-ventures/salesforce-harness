import { LightningElement, api } from 'lwc';
import { FormController } from 'harness/recordForm';

// lightning-record-view-form: feeds slotted output fields with a sample record.
export default class RecordViewForm extends LightningElement {
    @api density;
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
        this.ctl = new FormController(this, 'view');
    }
    connectedCallback() {
        this.connected = true;
        this.ctl.load();
    }
    disconnectedCallback() {
        this.connected = false;
    }
}
