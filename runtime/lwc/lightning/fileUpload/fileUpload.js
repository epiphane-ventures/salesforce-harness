import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref, labelClass, notice, delay, latency } from 'harness/util';

let docSeq = 0;
function fakeDoc(prefix) {
    docSeq += 1;
    return prefix + String(docSeq).padStart(12, '0') + 'AAA';
}

// lightning-file-upload: files are not sent anywhere; 'uploadfinished' fires with fake ids.
export default class FileUpload extends LightningElement {
    @api label;
    @api name;
    @api recordId;
    @api accept;
    @api fileFieldName;
    @api fileFieldValue;
    @api variant = 'standard';
    _multiple = false;
    _disabled = false;
    dragging = false;
    uploading = false;

    @api
    get multiple() {
        return this._multiple;
    }
    set multiple(v) {
        this._multiple = bool(v);
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get labelCls() {
        return labelClass(this.variant);
    }
    get acceptString() {
        return Array.isArray(this.accept) ? this.accept.join(',') : this.accept;
    }
    get dropzoneClass() {
        return classSet({ 'slds-file-selector__dropzone': true, 'slds-has-drag-over': this.dragging });
    }
    get uploadHref() {
        return iconHref('utility:upload');
    }
    get isDisabled() {
        return this._disabled || this.uploading;
    }

    handleChange(e) {
        e.stopPropagation();
        this.upload(Array.from(e.target.files || []));
        e.target.value = '';
    }
    handleDragOver(e) {
        e.preventDefault();
        this.dragging = true;
    }
    handleDragLeave() {
        this.dragging = false;
    }
    handleDrop(e) {
        e.preventDefault();
        this.dragging = false;
        if (this.isDisabled) return;
        const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
        this.upload(this._multiple ? files : files.slice(0, 1));
    }
    upload(list) {
        if (!list.length) return;
        this.uploading = true;
        delay(latency() + 300).then(() => {
            this.uploading = false;
            const files = list.map((f) => ({
                name: f.name,
                documentId: fakeDoc('069'),
                contentVersionId: fakeDoc('068'),
                contentBodyId: fakeDoc('05T'),
                mimeType: f.type,
            }));
            notice('Uploaded ' + files.map((f) => f.name).join(', ') + (this.recordId ? ' to ' + this.recordId : ''));
            this.dispatchEvent(new CustomEvent('uploadfinished', { detail: { files } }));
        });
    }
}
