import { LightningElement, api } from 'lwc';
import { iconInfo, classSet } from 'harness/util';

// lightning-icon: SLDS sprite icon.
export default class Icon extends LightningElement {
    @api iconName;
    @api src;
    @api size = 'medium';
    @api variant;
    @api alternativeText;
    @api title;

    get info() {
        return iconInfo(this.iconName) || { category: 'utility', name: '', href: '', cssName: '' };
    }
    get href() {
        return this.src || this.info.href;
    }
    get isUtility() {
        return this.info.category === 'utility';
    }
    get containerClass() {
        const i = this.info;
        return classSet({
            'slds-icon_container': true,
            'slds-icon_container_circle': i.category === 'action',
            [i.cssName]: !!i.cssName && !this.src,
        });
    }
    get iconClass() {
        const v = this.variant;
        const s = this.size;
        return classSet({
            'slds-icon': true,
            ['slds-icon_' + s]: !!s && s !== 'medium',
            'slds-icon-text-default': this.isUtility && !v,
            'slds-icon-text-warning': v === 'warning',
            'slds-icon-text-error': v === 'error',
            'slds-icon-text-success': v === 'success',
            'slds-icon-text-light': v === 'light',
        });
    }
    get tooltip() {
        return this.title || this.alternativeText;
    }
}
