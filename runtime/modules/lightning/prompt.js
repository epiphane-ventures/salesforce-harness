// lightning/prompt stand-in: LightningPrompt-style SLDS dialog.
import { openDialog } from 'harness/dialog';

export default class LightningPrompt {
    static open(options) {
        return openDialog('prompt', options || {});
    }
}
