import { LightningElement, api } from 'lwc';
import { classSet, iconHref } from 'harness/util';

// lightning-vertical-navigation-item (also the base for the -icon and -badge variants)
export default class VerticalNavigationItem extends LightningElement {
    @api label;
    @api name;
    @api href;
    @api iconName;
    @api badgeCount;
    @api assistiveText;
    selected = false;

    connectedCallback() {
        const reg = {
            name: () => this.name,
            setSelected: (on) => { this.selected = on; },
        };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registernavitem', { bubbles: true, composed: true, detail: reg }));
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }
    get itemClass() {
        return classSet({ 'slds-nav-vertical__item': true, 'slds-is-active': this.selected });
    }
    get current() {
        return this.selected ? 'page' : null;
    }
    get linkHref() {
        return this.href || '#';
    }
    get svgHref() {
        return iconHref(this.iconName);
    }
    get hasBadge() {
        return this.badgeCount !== undefined && this.badgeCount !== null && this.badgeCount !== '';
    }
    handleClick(e) {
        if (!this.href) e.preventDefault();
        if (this.reg && this.reg.select) this.reg.select();
    }
}
