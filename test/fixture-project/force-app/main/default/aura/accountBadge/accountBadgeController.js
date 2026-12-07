({
    pick: function (component) {
        var e = component.getEvent('onpick');
        e.setParams({ label: component.get('v.label') });
        e.fire();
    }
})
