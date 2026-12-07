import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-layout: the SLDS grid classes go on the host so slotted layout items are the flex children.
export default class Layout extends LightningElement {
    _h;
    _v;
    _multi = false;
    _pull;
    applied = [];

    @api
    get horizontalAlign() {
        return this._h;
    }
    set horizontalAlign(v) {
        this._h = v;
        this.sync();
    }
    @api
    get verticalAlign() {
        return this._v;
    }
    set verticalAlign(v) {
        this._v = v;
        this.sync();
    }
    @api
    get multipleRows() {
        return this._multi;
    }
    set multipleRows(v) {
        this._multi = bool(v);
        this.sync();
    }
    @api
    get pullToBoundary() {
        return this._pull;
    }
    set pullToBoundary(v) {
        this._pull = v;
        this.sync();
    }

    connectedCallback() {
        this.connected = true;
        this.sync();
    }

    computeClasses() {
        const c = ['slds-grid'];
        const h = { center: 'slds-grid_align-center', space: 'slds-grid_align-space', spread: 'slds-grid_align-spread', end: 'slds-grid_align-end' }[this._h];
        if (h) c.push(h);
        const v = { start: 'slds-grid_vertical-align-start', center: 'slds-grid_vertical-align-center', end: 'slds-grid_vertical-align-end', stretch: 'slds-grid_vertical-stretch' }[this._v];
        if (v) c.push(v);
        if (this._multi) c.push('slds-wrap');
        if (this._pull) c.push('slds-grid_pull-padded-' + this._pull);
        return c;
    }

    sync() {
        if (!this.connected) return;
        const next = this.computeClasses();
        this.applied.filter((c) => !next.includes(c)).forEach((c) => this.classList.remove(c));
        next.forEach((c) => this.classList.add(c));
        this.applied = next;
    }
}
