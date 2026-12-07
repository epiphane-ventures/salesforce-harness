import { LightningElement, api } from 'lwc';
import { bool, iconHref } from 'harness/util';

// lightning-menu-item: tells the enclosing lightning-button-menu which value was picked.
export default class MenuItem extends LightningElement {
    @api label;
    @api value;
    @api prefixIconName;
    @api iconName;
    @api href;
    @api target;
    @api draftAlternativeText;
    @api isDraft;
    _disabled = false;
    _checked;

    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }
    @api
    get checked() {
        return this._checked;
    }
    set checked(v) {
        this._checked = v === undefined ? undefined : bool(v);
    }

    get itemClass() {
        return this._checked ? 'slds-dropdown__item slds-is-selected' : 'slds-dropdown__item';
    }
    get hasCheck() {
        return this._checked !== undefined;
    }
    get checkClass() {
        return 'slds-icon slds-icon_selected slds-icon_x-small slds-icon-text-default slds-m-right_x-small';
    }
    get checkHref() {
        return iconHref('utility:check');
    }
    get prefixHref() {
        return iconHref(this.prefixIconName);
    }
    get suffixHref() {
        return iconHref(this.iconName);
    }
    get linkHref() {
        return this.href || '#';
    }
    get ariaDisabled() {
        return this._disabled ? 'true' : 'false';
    }
    get ariaChecked() {
        return this._checked === undefined ? null : String(this._checked);
    }

    handleClick(e) {
        if (!this.href) e.preventDefault();
        if (this._disabled) {
            e.preventDefault();
            return;
        }
        this.dispatchEvent(new CustomEvent('harness_menuselect', { bubbles: true, composed: true, detail: { value: this.value } }));
    }
    @api focus() {
        const a = this.template.querySelector('a');
        if (a) a.focus();
    }
}
