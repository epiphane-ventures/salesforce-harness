// lightning/modal stand-in. Subclasses render <lightning-modal-header/body/footer> in their template.
import { LightningElement, createElement, registerDecorators } from 'lwc';
import { closeButton } from 'harness/dialog';

let seq = 0;

export default class LightningModal extends LightningElement {
    // Called by the subclass to close the modal and resolve open().
    close(result) {
        this.dispatchEvent(new CustomEvent('harness_modalclose', { detail: { result } }));
    }

    static open(props) {
        const Ctor = this;
        const p = props || {};
        return new Promise((resolve) => {
            seq += 1;
            const el = createElement('lightning-modal-host-' + seq, { is: Ctor });
            Object.keys(p).forEach((k) => {
                const v = p[k];
                if (/^on[a-z]/.test(k) && typeof v === 'function') {
                    el.addEventListener(k.slice(2), v);
                    return;
                }
                try { el[k] = v; } catch (e) { console.warn('LightningModal.open: cannot set ' + k, e); }
            });
            el.style.display = 'contents';

            const size = p.size ? ' slds-modal_' + p.size : '';
            const section = document.createElement('section');
            section.className = 'slds-modal slds-fade-in-open' + size;
            section.setAttribute('role', 'dialog');
            section.setAttribute('aria-modal', 'true');
            if (p.label) section.setAttribute('aria-label', p.label);
            const container = document.createElement('div');
            container.className = 'slds-modal__container';
            const backdrop = document.createElement('div');
            backdrop.className = 'slds-backdrop slds-backdrop_open';

            let closed = false;
            function finish(result) {
                if (closed) return;
                closed = true;
                document.removeEventListener('keydown', onKey, true);
                section.remove();
                backdrop.remove();
                resolve(result);
            }
            function userClose() {
                if (!el.disableClose) finish(undefined);
            }
            function onKey(e) {
                if (e.key === 'Escape') userClose();
            }

            el.addEventListener('harness_modalclose', (e) => finish(e.detail && e.detail.result));
            container.appendChild(closeButton(userClose));
            container.appendChild(el);
            section.appendChild(container);
            document.body.appendChild(section);
            document.body.appendChild(backdrop);
            document.addEventListener('keydown', onKey, true);
        });
    }
}

// Public API of the base class (decorators are not available in a plain module).
registerDecorators(LightningModal, {
    publicProps: {
        label: { config: 0 },
        size: { config: 0 },
        description: { config: 0 },
        disableClose: { config: 0 },
    },
    publicMethods: ['close'],
});
