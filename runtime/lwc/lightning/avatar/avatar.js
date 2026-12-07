import { LightningElement, api } from 'lwc';
import { classSet, iconInfo } from 'harness/util';

// lightning-avatar
export default class Avatar extends LightningElement {
    @api src;
    @api initials;
    @api alternativeText;
    @api fallbackIconName = 'standard:user';
    @api size = 'medium';
    @api variant = 'square';
    imageFailed = false;

    get avatarClass() {
        return classSet({ 'slds-avatar': true, ['slds-avatar_' + this.size]: !!this.size, 'slds-avatar_circle': this.variant === 'circle' });
    }
    get showImage() {
        return !!this.src && !this.imageFailed;
    }
    get showInitials() {
        return !this.showImage && !!this.initials;
    }
    get initialsClass() {
        const info = iconInfo(this.fallbackIconName);
        return 'slds-avatar__initials ' + (info ? info.cssName : 'slds-icon-standard-user');
    }
    handleError() {
        this.imageFailed = true;
    }
}
