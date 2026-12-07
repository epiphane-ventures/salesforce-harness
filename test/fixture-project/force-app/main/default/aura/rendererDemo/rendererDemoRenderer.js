({
    render: function (component, helper) {
        var ret = this.superRender();
        return ret;
    },
    afterRender: function (component, helper) {
        this.superAfterRender();
        var el = component.getElement();
        el.setAttribute('data-after-render', 'yes');
        component.set('v.ticks', 1);
    },
    rerender: function (component) {
        this.superRerender();
        component.getElement().setAttribute('data-rerendered', String(component.get('v.ticks')));
    }
})
