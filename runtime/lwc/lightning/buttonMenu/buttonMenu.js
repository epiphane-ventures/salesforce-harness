import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref } from 'harness/util';

// lightning-button-menu: menu items are slotted lightning-menu-item elements.
export default class ButtonMenu extends LightningElement {
    @api label;
    @api iconName = 'utility:down';
    @api iconSize = 'medium';
    @api alternativeText = 'Show menu';
    @api title;
    @api variant = 'border';
    @api menuAlignment = 'left';
    @api name;
    @api value;
    @api tooltip;
    @api nubbin;
    @api draftAlternativeText;
    @api loadingStateAlternativeText = 'Loading';
    _disabled = false;
    _loading = false;
    open = false;
    docClick = (e) => this.onDocClick(e);

    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }
    @api
    get isLoading() {
        return this._loading;
    }
    set isLoading(v) {
        this._loading = bool(v);
    }

    constructor() {
        super();
        // Selection from a slotted lightning-menu-item.
        this.addEventListener('harness_menuselect', (e) => {
            e.stopPropagation();
            this.close();
            this.dispatchEvent(new CustomEvent('select', { detail: { value: e.detail.value }, cancelable: true }));
        });
    }

    disconnectedCallback() {
        document.removeEventListener('click', this.docClick, true);
    }

    get triggerClass() {
        return classSet({ 'slds-dropdown-trigger': true, 'slds-dropdown-trigger_click': true, 'slds-is-open': this.open });
    }
    get dropdownClass() {
        const a = this.menuAlignment || 'left';
        return classSet({
            'slds-dropdown': true,
            'slds-dropdown_left': a === 'left' || a === 'auto',
            'slds-dropdown_right': a === 'right',
            'slds-dropdown_center': a === 'center',
            'slds-dropdown_bottom': /^bottom/.test(a),
            'slds-dropdown_bottom-left': a === 'bottom-left',
            'slds-dropdown_bottom-right': a === 'bottom-right',
            'slds-dropdown_actions': true,
        });
    }
    get buttonClass() {
        if (this.label) return 'slds-button slds-button_neutral';
        const v = this.variant;
        return classSet({
            'slds-button': true,
            'slds-button_icon': true,
            'slds-button_icon-border': v === 'border',
            'slds-button_icon-border-filled': v === 'border-filled',
            'slds-button_icon-border-inverse': v === 'border-inverse',
            'slds-button_icon-container': v === 'container',
            'slds-button_icon-inverse': v === 'bare-inverse',
            ['slds-button_icon-' + this.iconSize]: !/^bare/.test(v) && !!this.iconSize && this.iconSize !== 'medium' && this.iconSize !== 'large',
        });
    }
    get svgClass() {
        if (this.label) return 'slds-button__icon slds-button__icon_right';
        const s = this.iconSize;
        return /^bare/.test(this.variant) && s && s !== 'medium' ? 'slds-button__icon slds-button__icon_' + s : 'slds-button__icon';
    }
    get href() {
        return iconHref(this.iconName || 'utility:down');
    }
    get expanded() {
        return this.open ? 'true' : 'false';
    }
    get computedTitle() {
        return this.title || this.tooltip;
    }

    toggle() {
        if (this._disabled) return;
        if (this.open) this.close();
        else {
            this.open = true;
            document.addEventListener('click', this.docClick, true);
            this.dispatchEvent(new CustomEvent('open'));
        }
    }
    close() {
        if (!this.open) return;
        this.open = false;
        document.removeEventListener('click', this.docClick, true);
        this.dispatchEvent(new CustomEvent('close'));
    }
    onDocClick(e) {
        const path = e.composedPath ? e.composedPath() : [];
        if (!path.includes(this.template.host)) this.close();
    }
    @api focus() {
        const b = this.template.querySelector('button');
        if (b) b.focus();
    }
}
