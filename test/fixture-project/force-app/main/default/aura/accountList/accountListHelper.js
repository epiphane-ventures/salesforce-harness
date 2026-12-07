({
    load: function (component) {
        var action = component.get('c.getAccounts');
        action.setParams({ filter: 'all' });
        action.setCallback(this, function (response) {
            if (response.getState() === 'SUCCESS') {
                component.set('v.accounts', response.getReturnValue());
            }
        });
        $A.enqueueAction(action);
    }
})
