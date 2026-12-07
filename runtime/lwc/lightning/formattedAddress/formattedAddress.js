import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-formatted-address
export default class FormattedAddress extends LightningElement {
    @api street;
    @api city;
    @api province;
    @api postalCode;
    @api country;
    @api latitude;
    @api longitude;
    @api showStaticMap;
    @api disabled;
    @api locale;

    get lines() {
        const cityLine = [this.city, [this.province, this.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        return [this.street, cityLine, this.country].filter(Boolean).map((t, i) => ({ key: 'l' + i, text: t }));
    }
    get href() {
        const q = this.latitude && this.longitude ? this.latitude + ',' + this.longitude : this.lines.map((l) => l.text).join(', ');
        return 'https://www.google.com/maps/place/' + encodeURIComponent(q);
    }
    get isLink() {
        return !bool(this.disabled) && this.lines.length > 0;
    }
}
