({
    shout: function (component) {
        var r = component.find('detail').shout('quiet words');
        component.set('v.status', 'method returned ' + r);
    },
    fireApp: function () {
        var e = $A.get('e.c:refreshAppEvt');
        e.setParams({ source: 'home' });
        e.fire();
    },
    create: function (component) {
        $A.createComponent('c:accountBadge', { label: 'Dynamic' }, function (newCmp, status) {
            if (status === 'SUCCESS') {
                var body = component.get('v.dynBody');
                body.push(newCmp);
                component.set('v.dynBody', body);
                component.set('v.status', 'created ' + body.length);
            }
        });
    },
    toast: function () {
        var t = $A.get('e.force:showToast');
        t.setParams({ title: 'Saved', message: 'Everything worked', type: 'success' });
        t.fire();
    }
})
