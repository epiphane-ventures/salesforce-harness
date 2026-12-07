import { LightningElement, api } from 'lwc';
import { bool, uid } from 'harness/util';

const CONTENT = { standard: 'slds-tabs_default__content', scoped: 'slds-tabs_scoped__content', vertical: 'slds-vertical-tabs__content' };

// lightning-tab: content is hidden while the tab is not active.
export default class Tab extends LightningElement {
    _label;
    _value;
    _title;
    _iconName;
    _endIconName;
    _error = false;
    @api iconAssistiveText;
    active = false;
    variant = 'standard';
    autoValue = uid('tab');

    @api get label() { return this._label; }
    set label(v) { this._label = v; this.notify(); }
    @api get value() { return this._value; }
    set value(v) { this._value = v; this.notify(); }
    @api get title() { return this._title; }
    set title(v) { this._title = v; this.notify(); }
    @api get iconName() { return this._iconName; }
    set iconName(v) { this._iconName = v; this.notify(); }
    @api get endIconName() { return this._endIconName; }
    set endIconName(v) { this._endIconName = v; this.notify(); }
    @api get showErrorIndicator() { return this._error; }
    set showErrorIndicator(v) { this._error = bool(v); this.notify(); }

    notify() {
        if (this.reg && this.reg.changed) this.reg.changed();
    }

    connectedCallback() {
        const reg = {
            host: this.template.host,
            value: () => (this._value !== undefined && this._value !== null ? this._value : this.autoValue),
            label: () => this._label,
            title: () => this._title,
            iconName: () => this._iconName,
            endIconName: () => this._endIconName,
            showErrorIndicator: () => this._error,
            isActive: () => this.active,
            setVariant: (v) => { this.variant = v; },
            setActive: (on) => {
                const was = this.active;
                this.active = on;
                if (on && !was) this.dispatchEvent(new CustomEvent('active'));
            },
        };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registertab', { bubbles: true, composed: true, detail: reg }));
    }

    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
        this.reg = null;
    }

    get contentClass() {
        return (CONTENT[this.variant] || CONTENT.standard) + (this.active ? ' slds-show' : ' slds-hide');
    }
}
