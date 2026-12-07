import { LightningElement, api } from 'lwc';

// lightning-map placeholder: lists the markers (no map tiles offline).
export default class MapPlaceholder extends LightningElement {
    @api mapMarkers;
    @api zoomLevel;
    @api center;
    @api markersTitle = 'Markers';
    @api listView;
    @api selectedMarkerValue;
    @api showFooter;
    @api options;

    get markers() {
        return (Array.isArray(this.mapMarkers) ? this.mapMarkers : []).map((m, i) => {
            const l = m.location || {};
            const addr = [l.Street, l.City, l.State, l.PostalCode, l.Country].filter(Boolean).join(', ') ||
                (l.Latitude !== undefined ? l.Latitude + ', ' + l.Longitude : '');
            return { key: 'm' + i, index: i, title: m.title || addr || 'Marker ' + (i + 1), address: addr, description: m.description, value: m.value };
        });
    }
    get count() {
        return this.markers.length;
    }
    handleSelect(e) {
        const m = this.markers[+e.currentTarget.dataset.index];
        if (m) this.dispatchEvent(new CustomEvent('markerselect', { detail: { selectedMarkerValue: m.value } }));
    }
}
