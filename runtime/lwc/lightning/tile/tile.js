import { LightningElement, api } from 'lwc';

// lightning-tile (type standard or media)
export default class Tile extends LightningElement {
    @api label;
    @api href;
    @api type = 'standard';
    @api actions;
    get isMedia() {
        return this.type === 'media';
    }
    get tileClass() {
        return this.isMedia ? 'slds-tile slds-media' : 'slds-tile';
    }
    get linkHref() {
        return this.href || '#';
    }
}
