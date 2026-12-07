// lightning/confirm stand-in: LightningPrompt-style SLDS dialog.
import { openDialog } from 'harness/dialog';

export default class LightningConfirm {
    static open(options) {
        return openDialog('confirm', options || {});
    }
}
