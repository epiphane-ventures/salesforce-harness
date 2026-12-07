# SF Harness

A local, offline viewer for Salesforce DX projects. Point it at a project folder and browse its
Aura components, Lightning Web Components and Lightning record pages in the browser, styled with
the project's own static resources and showing its custom labels. You don't need an org,
a login or a deployment.

It's meant for looking at UI: checking styling, trying out CSS changes, and reviewing many
components quickly. It's not a test runner. Nothing ever talks to Salesforce, so server calls
return sample data instead.

## Requirements

- Node.js 18 or newer (works on 20, 22, 24, 26)
- A Salesforce DX project on disk (for example one pulled with `sf project retrieve start`)

## Install

```bash
npm install
```

## Run

```bash
node harness.js /path/to/your/sfdx-project
```

The project folder is the one that contains `sfdx-project.json`. The viewer opens at
http://127.0.0.1:3333/. Options:

| Option | Meaning |
|---|---|
| `--port=3333` | Port to listen on |
| `--host=127.0.0.1` | Interface to listen on (keep the default unless you know you need another) |
| `--data=<dir>` | Where edited sample data and settings are kept (default `.harness-data/` in this folder) |
| `--no-open` | Don't open a browser window |

The harness only reads the project folder. It never writes to it.

## What you get

- **Component list** of every Aura component and application, every LWC, and every Lightning
  record page (FlexiPage), with a name filter.
- **Live preview** in an isolated frame, with width presets (desktop, laptop, tablet, mobile).
- **Site frame**: wrap a component in any of the project's Experience Cloud theme layouts
  (components implementing `forceCommunity:themeLayout`), with a navigation menu from the
  project's `navigationMenus`.
- **SLDS choice**: the built-in Lightning Design System, an SLDS copy from the project's static
  resources, or none.
- **Attributes panel**: change a component's attribute values and re-render.
- **Sample values**: attributes that nothing sets get a value, so previews aren't empty. The
  default from the component's `.design` file (or the LWC `js-meta.xml`) is used first; otherwise
  a value is generated from the type and name (text, numbers, dates, emails, records for sObject
  types, three items for lists). Switches and states (`Boolean` attributes, names such as
  `errorMessage`, `isLoading`, `showDetails`) are left empty so no error banners or spinners appear.
  The Attributes panel tags these values `sample` or `design default`. Settings has the choice of
  all components, the previewed component only, or off.
- **Branding panel**: branding values (colours, fonts) that feed the design tokens. They're read
  from branding set files in the project (`*.brandingSet-meta.xml`, or `brandingSets/*.json` in a
  site bundle), and any value can be changed or added by hand. Each branding property sets a list
  of standard tokens (for example `ActionColor` sets `colorBrand`, `brandAccessible` and the brand
  button tokens). The list is a best guess and can be edited per property. A property whose name
  starts with `--` is applied as a CSS variable.
- **Server calls panel**: every Apex call the preview makes is listed. Sample data is generated
  from the Apex method's return type (including wrapper classes) and the object's fields. You can
  edit the JSON for any call and it's saved for next time.
- **Problems panel**: script errors, tags the harness doesn't know, missing labels and modules.
- **Source panel**: the component's files.
- **Custom CSS panel**: CSS added after everything else in every preview, so you can try colours
  and fonts across all components without touching the project.

## How it works

- **Aura** has no open-source runtime, so `runtime/aura/` provides a stand-in written for this
  tool. It parses component markup, evaluates `{!expressions}`, runs controllers, helpers and
  renderers, and supports attributes, two-way binding, `aura:if`, `aura:iteration`, inheritance
  (`extends`, `aura:set`, `getSuper`), component and application events, `aura:method`,
  `$A.createComponent`, `ltng:require`, `$Label`, `$Resource`, and the `$A.util` and
  `$A.localizationService` helpers. `lightning:*`, `ui:*` and `force:*` base components are
  re-implemented with SLDS markup.
- **LWC** bundles are compiled on the fly with the open-source `lwc` compiler and run on the
  open-source engine with synthetic shadow, as on the platform. `lightning-*` base components and
  `lightning/*` modules (`navigation`, `uiRecordApi`, `platformShowToastEvent`, and others) are
  stand-ins. `@salesforce/label`, `@salesforce/resourceUrl`, `@salesforce/apex` and
  `@salesforce/schema` imports resolve against the project.
- **Static resources** are served from the project, both as folders and as zip archives, under the
  same `/resource/...` URLs Salesforce uses, so relative URLs inside CSS (fonts, images) work.
- **Design tokens**: `t(name)`, `token(name)` and expressions such as `t('1px solid ' + colorBorder)`
  in Aura CSS are replaced with values. Values come from, in order: the standard Salesforce tokens
  shipped with SLDS, the branding values, then the project's `.tokens` bundles (`defaultTokens`
  last). Token values can reference other tokens with `{!name}`. Every token is also defined as a
  `--lwc-<name>` CSS variable, as Salesforce does at runtime. Where branding changes the brand,
  link, text or font tokens, the SLDS buttons, links and text are recoloured to match. Unknown
  tokens are listed in the Problems panel.
- **Record pages** are laid out from the FlexiPage regions. Custom components render for real;
  standard platform components show as titled placeholders, apart from the highlights panel,
  record details and tabs, which are approximated.

## Limitations

- It's an approximation of the platform. Layout and styling are usually close, but behaviour that
  depends on real data, sharing, the Lightning Data Service cache or platform internals isn't
  reproduced.
- Standard platform components that aren't re-implemented render as labelled placeholders.
- Branding configured only in an org (not in project files) isn't visible until it's retrieved or
  typed into the Branding panel. Logo and image branding values aren't applied.
- Experience Cloud page layouts (ExperienceBundle) aren't read. Pick a theme layout and menu in
  the toolbar instead.
- Locker Service and Lightning Web Security aren't emulated, so code they would block may run here.

## Tests

```bash
npm test
```

`test/fixture-project` is a small made-up project used by the tests and handy for trying the viewer:

```bash
node harness.js test/fixture-project
```
