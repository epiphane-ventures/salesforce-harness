// lightning/alert stand-in: LightningPrompt-style SLDS dialog.
import { openDialog } from 'harness/dialog';

export default class LightningAlert {
    static open(options) {
        return openDialog('alert', options || {});
    }
}
