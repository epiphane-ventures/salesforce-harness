import { LightningElement, api } from 'lwc';
import { bool, classSet } from 'harness/util';

// lightning-vertical-navigation: items register and report clicks here.
export default class VerticalNavigation extends LightningElement {
    @api ariaLabel;
    _selected;
    _shaded = false;
    _compact = false;
    items = [];

    @api
    get selectedItem() {
        return this._selected;
    }
    set selectedItem(v) {
        this._selected = v;
        this.apply();
    }
    @api
    get shaded() {
        return this._shaded;
    }
    set shaded(v) {
        this._shaded = bool(v);
    }
    @api
    get compact() {
        return this._compact;
    }
    set compact(v) {
        this._compact = bool(v);
    }

    constructor() {
        super();
        this.addEventListener('harness_registernavitem', (e) => {
            e.stopPropagation();
            const it = e.detail;
            this.items = this.items.concat(it);
            it.select = () => this.select(it);
            it.unregister = () => { this.items = this.items.filter((x) => x !== it); };
            it.setSelected(it.name() === this._selected);
        });
    }

    apply() {
        this.items.forEach((it) => it.setSelected(it.name() === this._selected));
    }

    select(it) {
        const name = it.name();
        const before = new CustomEvent('beforeselect', { cancelable: true, detail: { name } });
        this.dispatchEvent(before);
        if (before.defaultPrevented) return;
        this._selected = name;
        this.apply();
        this.dispatchEvent(new CustomEvent('select', { detail: { name } }));
    }

    get navClass() {
        return classSet({ 'slds-nav-vertical': true, 'slds-nav-vertical_compact': this._compact, 'slds-nav-vertical_shade': this._shaded });
    }
}
