# Callout Block for Editor.js

**English** · [Русский](README.ru.md)

[![npm version](https://img.shields.io/npm/v/editorjs-callout)](https://www.npmjs.com/package/editorjs-callout)
[![Tests on main](https://github.com/webdevmurad/editorjs-callout/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/webdevmurad/editorjs-callout/actions/workflows/test.yml?query=branch%3Amain)
[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/webdevmurad/editorjs-callout/blob/main/LICENSE)

Add notes, tips, warnings, examples, and prohibitions to Editor.js. Choose Minimal or Card, edit the title, format the text, and add links.

**[Try the live demo →](https://webdevmurad.github.io/editorjs-callout/?lang=en)** · [Install](#install) · [Usage](#use-with-editorjs)

![A Note becomes an Example. The author edits the title and text, then previews Card and Minimal in read-only mode.](assets/callout-block-demo.gif)

> **Project history**
>
> Originally written in 2023 for [Kalimat](https://kalimat.io/). The plugin was later refined with the help of OpenAI Codex.

## Install

### Install from npm

```sh
npm install @editorjs/editorjs@2.31.7 editorjs-callout@1.1.0
```

### Install from a GitHub tag

Install [v1.1.0](https://github.com/webdevmurad/editorjs-callout/releases/tag/v1.1.0) from GitHub into an app that bundles ES modules and CSS. Install the Editor.js peer dependency for editing. The package installs DOMPurify and parse5.

```sh
npm install @editorjs/editorjs@2.31.7 git+https://github.com/webdevmurad/editorjs-callout.git#v1.1.0
```

The GitHub install builds the package from source. Use Node.js 20.19 or later on the 20.x line, 22.12 or later on the 22.x line, or Node.js 24 and later. The example below was tested with Editor.js 2.31.7.

### Install a built release archive

Download the npm archive from the **Assets** section of the release into your project directory and run the command below there. [editorjs-callout-1.1.0.tgz](https://github.com/webdevmurad/editorjs-callout/releases/download/v1.1.0/editorjs-callout-1.1.0.tgz)

```sh
npm install @editorjs/editorjs@2.31.7 ./editorjs-callout-1.1.0.tgz
```

The archive includes the built JavaScript, TypeScript declarations, and CSS. Import them as shown below.

## Use with Editor.js

Add an editor holder to the page:

```html
<div id="editorjs"></div>
```

Register the block and import its stylesheet in your application entry point:

```js
import EditorJS from '@editorjs/editorjs'
import { CalloutBlock, CALLOUT_BLOCK_TYPE } from 'editorjs-callout'
import 'editorjs-callout/style.css'

const editor = new EditorJS({
    holder: 'editorjs',
    tools: {
        [CALLOUT_BLOCK_TYPE]: {
            class: CalloutBlock,
            inlineToolbar: ['bold', 'italic', 'link'],
            config: { placeholder: 'Write a callout…' },
        },
    },
    data: {
        blocks: [
            {
                type: CALLOUT_BLOCK_TYPE,
                data: {
                    code: 'tip',
                    title: 'Before you publish',
                    text: 'Save a <b>backup</b> of your draft.',
                },
            },
        ],
    },
})
```

The tool key is `calloutBlock`. The block supports Editor.js read-only mode.

Press `Enter` or `Shift+Enter` in the callout body to start a new line. To add a separate block, use the Editor.js `+` menu.

TypeScript users can also import `CalloutBlockConfig` and `CalloutBlockData` from `editorjs-callout`.

### Default variant for new Callouts

When building from the current source, set `defaultVariant` in the tool's `config` to choose how new Callouts start.

```js
config: { placeholder: 'Write a callout…', defaultVariant: 'warning' },
```

Choose `note`, `tip`, `warning`, `example`, `prohibition` or a configured custom code. With the full menu, a missing or invalid option defaults to `note`.

Editor.js passes `data: {}` for a new block. A completely empty object in a document is treated the same way. If the block has any saved fields, Callout uses its `data.code` and falls back to `note` when that code is missing or unknown.

### Choose the variants in the settings menu

When building from the current source, use `config.variants` to choose which variants appear in the block settings and in what order.

```js
config: {
    variants: ['warning', 'tip'],
    defaultVariant: 'tip',
},
```

- The menu in this example offers Warning and Tip. New blocks start as Tip. If `defaultVariant` is missing, invalid, or outside the menu, new blocks use the first available choice (Warning here).
- The menu ignores unknown codes and keeps only the first occurrence of each code. Omitting `variants`, passing a non-array, or providing no valid choices restores the five built-in variants followed by valid custom variants in configuration order.
- A saved variant outside the menu keeps its appearance and code in editing and read-only modes. Saving preserves it until the user selects another variant.

### Custom variants and icons

In the current source, add `customVariants` to an editor's tool configuration. This example starts new blocks as Homework and replaces the built-in Note icon.

```js
config: {
    customVariants: [
        {
            code: 'homework',
            title: 'Homework',
            icon: '📚',
            accent: 'light-dark(#512080, #eacaff)',
            surface: 'light-dark(#faf5ff, #302040)',
        },
        { code: 'success', title: 'Completed', icon: '✅' },
    ],
    icons: { note: '📝' },
    variants: ['note', 'homework', 'success'],
    defaultVariant: 'homework',
},
```

- Each entry needs a stable `code` matching `^[a-z][a-z0-9_-]*$`, a nonblank `title` and a nonblank `icon`. Use plain text or emoji for icons. Labels and icons are displayed as text, including any HTML or SVG. Use the title as a translation key in `i18n.messages.tools.calloutBlock`.
- Invalid entries and built-in code conflicts are ignored. The first valid entry for a code wins. Use `icons` to replace a built-in icon without changing its code or label. Blank or invalid overrides keep the original icon.
- Optional `accent` and `surface` accept CSS colors in both layouts. The editor's CSS properties, such as `--editorjs-callout-homework-accent` and `--editorjs-callout-homework-surface`, take precedence. Missing or invalid colors use the layout defaults.
- Only the code is saved for the variant. Supply the same definitions when reopening a document, including in read-only mode. Without a matching definition the block displays as Note and saves as `note`. The entered title and formatted text survive.
- In TypeScript, import the types `CalloutVariant` and `CalloutBlockConfig` from `editorjs-callout`. Use `CalloutBlockConfig<'homework' | 'success'>` to check your custom codes in the definitions, menu and default. Without `customVariants` only built-in codes are accepted.

### Convert between paragraphs and Callouts

When building from the current source, open the six-dot block menu and choose **Convert to**.

- In a paragraph, choose **Callout Block**. The entire paragraph becomes the body of a new Callout. The tool uses `defaultVariant` and `variants` just as it does for a new block. The title field starts empty.
- In a Callout, choose **Text**. A custom title becomes the first line of the paragraph as plain text. The body follows on the next line. Automatic variant labels are omitted. Converting back keeps that first line in the body and does not restore the title or variant.

Callout sanitizes HTML in both directions. With the standard Editor.js paragraph, bold, italic, links and line breaks survive conversion. On export, `<strong>` and `<em>` become `<b>` and `<i>`.

Editor.js 2.31.7 uses top-level sanitizer rules for conversions. Callout mirrors the built-in paragraph's enabled formatting rules there for the current editor instance. This also applies to conversions from other tools into that paragraph.

### Saved JSON

`await editor.save()` returns the full Editor.js document. This is the saved JSON for the Tip block above. Store the returned object and pass it as the `data` option when creating the editor again.

```json
{
  "time": 1798354202045,
  "blocks": [
    {
      "id": "toPjMS--jm",
      "type": "calloutBlock",
      "data": {
        "id": "toPjMS--jm",
        "code": "tip",
        "title": "Before you publish",
        "text": "Save a <b>backup</b> of your draft."
      }
    }
  ],
  "version": "2.31.7"
}
```

- Use the top-level block `id` with the Editor.js API. Inserting a copy with `editor.blocks.insert()` and the same `data` gives the copy a new block ID.
- Callout preserves the legacy `data.id` on save. If it is missing, blank, `null`, or the string `"null"`, Callout uses the Editor.js block ID. Copies can share the same `data.id`.
- Each Callout instance gets a unique HTML `id` for its wrapper. This DOM ID can change on reload and is never written to the saved JSON.
- `data.code` is the stable variant key, independent of the displayed label. Use a built-in or configured custom code. An empty or unknown code uses `note`.
- `data.title` is an optional plain-text title. Omitting it or clearing the field restores the selected variant’s default title.
- `data.text` is the formatted HTML body. The block sanitizes it when loading and saving, keeping supported formatting such as `<b>`.

When loading HTML from `data.text`, Callout puts each list item on a separate line, including nested items in document order. Table rows start on separate lines, with ` · ` between cells. For example, two adjacent cells containing `12` and `34` become `12 · 34`. Saving keeps the line breaks and supported inline formatting and removes the list and table markup.

### Render saved Callouts without Editor.js

Use `editorjs-callout/renderer` in Node.js or in a browser. Install just `editorjs-callout` for a read-only site. Import `editorjs-callout/style.css` once in your client entry or include the stylesheet on the page. The same CSS variables and color schemes apply.

This server-side example returns an HTML string containing only the Callouts from an Editor.js document.

```js
import { renderCallout } from 'editorjs-callout/renderer'

export function renderArticle(saved) {
    return saved.blocks
        .filter((block) => block.type === 'calloutBlock')
        .map((block) => renderCallout(block.data, {
            appearance: 'card',
            translations: { 'Совет': 'Tip', 'Homework': 'Assignment' },
            customVariants: [{ code: 'homework', title: 'Homework', icon: '📚' }],
        }))
        .join('')
}
```

- Pass the saved `block.data` object. The renderer reads `code`, an optional plain-text `title` and formatted `text`. It ignores `id` and emits no controls or DOM IDs. Unknown codes and missing data fall back to Note.
- You can omit the second argument. Set `appearance` to `'minimal'` (default) or `'card'`. Reuse the editor's `customVariants` and `icons`. The `translations` dictionary uses the original labels as keys, just like Editor.js. A saved title takes precedence.
- Titles, translations and supplied icons are escaped. The body keeps `b`, `strong`, `i`, `em`, `span`, `div`, `br` and `a`. Only link `href` values survive, for relative URLs, HTTP(S), `mailto`, `tel` and `sms`. Insert the result in an HTML body.
- Import the types `CalloutBlockData`, `CalloutVariant` and `RenderCalloutOptions` from the same subpath. Node.js uses parse5 without browser globals. The browser build uses DOMPurify. The editor bundle does not include the renderer or parse5.

### Light and dark themes

When building from the current source, Callout follows the editor container’s CSS `color-scheme`. Set `color-scheme: dark` on the container or an ancestor for a dark theme, or `color-scheme: light dark` to follow the system preference.

### Choose the Callout layout

When building from the current source, Callouts use **Minimal** by default. A subtle background and a stripe at the start of the block highlight the variant. To use **Card** with a neutral surface and a tinted icon tile, set `appearance` in the tool's `config`.

```js
config: { appearance: 'card', defaultVariant: 'tip' },
```

Use `'minimal'` or omit `appearance` to restore Minimal. Invalid values also fall back to Minimal. The layout applies to all variants in this editor, including existing blocks and read-only views. It is independent of `defaultVariant` and `variants` and is never saved in the document.

### Collapsible Callouts

In Editor.js, add these options to the tool's `config` to start each Callout with its body hidden.

```js
config: { collapsible: true, defaultCollapsed: true },
```

- `collapsible` (boolean, default `false`) adds a separate button beside the title in editing and read-only modes. Without it, the body stays visible and `defaultCollapsed` is ignored.
- `defaultCollapsed` (boolean, default `false`) sets the initial state. Each block opens and closes independently. Saving keeps the full content and omits the open or closed state. Reloading applies the configured default again.

Click or tap the button, or focus it with Tab and press Enter or Space. The icon and title stay visible. Editing the title does not toggle the block. When the body is hidden, Enter in the title moves focus to the button.

Translate `Expand callout` and `Collapse callout` in `i18n.messages.tools.calloutBlock`. The standalone HTML renderer always shows the full content without controls.

### Customize Callout styles

Set CSS custom properties on the editor container. They work with both layouts in editing and read-only modes. Other editors keep their own styles.

```css
#editorjs {
    --editorjs-callout-padding: 12px 20px;
    --editorjs-callout-border-radius: 6px;
    --editorjs-callout-tip-accent: light-dark(#0f766e, #5eead4);
    --editorjs-callout-tip-surface: light-dark(#f0fdfa, #042f2e);
}
```

Both layouts use `15px 16px` padding. Minimal rounds the corners along the stripe to `3px` and the opposite corners to `9px`. Card uses `15px` corners. The radius override applies to all four corners.

Replace `tip` in the color properties with any built-in or configured custom code. The accent colors the icon, links and focus outline. In Minimal it also colors the title and stripe. In Card the title and border stay neutral. The surface sets the block background in either layout.

Use a single color for both themes or `light-dark(light, dark)` to follow `color-scheme`. Omit a property to keep its default. Check text and link contrast in both themes.

### Translate variant labels and accessible field names

Pass the following object as the `i18n` option in your Editor.js configuration. In `i18n.messages.tools.calloutBlock`, keep the Russian variant keys and replace the values with your translations. Variants without translations keep their original Russian labels.

```js
const i18n = {
    messages: {
        tools: {
            calloutBlock: {
                'Заметка': 'Note',
                'Совет': 'Tip',
                'Важно': 'Important',
                'Пример': 'Example',
                'Запрет': 'Prohibition',
            },
        },
    },
}
```

To see the translations, hover over a callout and open its six-dot settings menu. Choose a variant and clear the title field to see the translated default title. This default also appears in read-only mode. Custom titles are displayed as entered.

The `Callout title` and `Callout text` keys in the same object set the names that screen readers announce for the editable title and body. For a Russian interface, add `'Callout title': 'Заголовок Callout'` and `'Callout text': 'Текст Callout'`. An omitted key keeps its default English name.

## Try the interactive demo

From a local clone, run `npm ci` and then `npm run dev`. Open the local URL printed by Vite. Add `?lang=en` or `?lang=ru` to choose the initial language.

Edit a title or select text to format it. Use the six-dot block menu to switch variants. Try Minimal and Card, light and dark themes, English and Russian, and read-only mode. Changing the interface language leaves your document text intact.

Choose **Save JSON** to display the result of `editor.save()`. Edit a block, then choose **Load JSON** to replace the document with the displayed snapshot. The snapshot lives in memory until you refresh the page. Copy it with the button in the JSON panel.

### Build and deploy the demo

The GitHub Pages project URL is [webdevmurad.github.io/editorjs-callout/](https://webdevmurad.github.io/editorjs-callout/). It becomes available after the first deployment. Editing, saving and reloading the document happen entirely in the browser.

After `npm ci`, run the following commands to preview the static site at [localhost](http://127.0.0.1:5187/editorjs-callout/).

```sh
npm run build:demo
npm run preview:demo
```

Vite builds the site in `dist-demo/` with the base path `/editorjs-callout/`. The library build stays in `dist/`. The npm package excludes the demo.

For the first deployment, select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**. Allow deployments from `main` in the `github-pages` environment. On pushes to `main`, [Deploy Callout demo](.github/workflows/pages.yml) uploads only `dist-demo/` and checks the deployed URL in Chromium at desktop and mobile widths. Local browser tests exercise the same scenarios against the preview server.

## Build from a local clone

Run `npm ci` to install the locked dependencies and build the package. To rebuild after changing the source, run `npm run build`. The JavaScript, TypeScript declarations, and stylesheet are written to `dist/`. Use `npm pack` to create a tarball you can install in another project.

Run `npm test` to rebuild the package and run the automated tests.

After `npm ci`, run `npm run check:size` on Node.js 24 to reproduce the bundle size check in the Tests workflow. It compares two Vite production builds of Editor.js, one with Callout and one without. Each JS and CSS file is compressed separately with gzip level 9. The added size, including DOMPurify, must stay within 18 KiB (18,432 bytes).

[Tests](.github/workflows/test.yml) runs on pushes to `dev` and `main` and on pull requests targeting either branch. Pushing a feature branch alone starts no tests. Updating a PR replaces its previous run without cancelling other PRs or branch builds.

| Target | Jobs | Checks |
| --- | ---: | --- |
| `dev`, only `README.md` or `README.ru.md` changed, or both | 1 | Build on Node.js 24, install the archive in a clean project, verify TypeScript, both packaged READMEs and bundle size |
| `dev`, all other changes or unknown diff | 4 | Same package checks plus Node.js 24 tests and separate Chromium, Firefox and WebKit jobs |
| `main`, every change | 7 | All four jobs plus Node.js 20.19.0, 22.12.0 and 26 tests |

Each job has a 10-minute timeout and uses `npm ci --ignore-scripts` to skip `prepare`. The Node.js 24 job reuses one build for the package, size and test steps.

Chromium and Firefox cache browser binaries by runner OS, architecture, browser and locked Playwright version. Their setup steps install system dependencies on each run. WebKit runs in the [official Playwright image](https://playwright.dev/docs/docker) with the browser and system libraries preinstalled. It skips the browser cache and installation step.

When updating Playwright, commit the updated `package-lock.json`. The Tests workflow uses the locked `playwright-core` version for both the cache keys and the `v<version>-noble` image tag. Check that Microsoft publishes that tag and that the WebKit job passes.

To run the browser suite locally, install the Playwright browsers.

```sh
npx playwright install --only-shell chromium firefox webkit
npm run test:browser
```

To run only one browser, pass its project name, for example `npm run test:browser -- --project=firefox`.

## Attach the npm package to a release

For tags that include the **Release package** workflow, publishing a GitHub Release builds the tagged revision, checks the package version against the tag, installs the archive in a clean project, and attaches it to the release. Verify that the workflow passed and the `.tgz` appears under **Assets**.

For an immutable release, push the tag and save the release as a draft. In GitHub Actions, run **Release package** with that tag before publishing the draft.

## Publishing to npm

Only a published stable GitHub Release can publish to npm. Use a `vX.Y.Z` tag matching the package version at the tip of `main`. Wait for **Tests** to pass on that exact `main` commit before publishing the release. Manual runs only prepare the GitHub asset.

### First publication (1.0.0)

1. Verify your npm email, enable 2FA and run `npm login` and `npm whoami` against the public registry. Check `npm view editorjs-callout maintainers`. A 404 does not reserve the name. If the package exists, confirm write access before proceeding.
2. In GitHub repository settings, restrict the `npm` environment to tags matching `v*`. Protect release tags and review changes to `.github/workflows/release.yml`.
3. If the package is missing, **Release package** stops after checking the release asset and reports the first publication in its summary. Download `editorjs-callout-1.0.0.tgz` from **Assets** into an empty directory. Compare this command's output with the summary and stop on any mismatch.

```sh
node -e "console.log('sha512-'+require('node:crypto').createHash('sha512').update(require('node:fs').readFileSync('editorjs-callout-1.0.0.tgz')).digest('base64'))"
```

4. Publish that file once with `npm publish ./editorjs-callout-1.0.0.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org/` and confirm 2FA. Re-run the original **Release package** run for the published release. Confirm **verify-npm** succeeds before advancing `main`.

### Subsequent releases

Within two days before the first automated publication, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) in the package settings. Choose GitHub Actions, owner `webdevmurad`, repository `editorjs-callout`, workflow `release.yml`, environment `npm` and allow `npm publish`. A new connection expires after two days without a successful publication. The GitHub-hosted runner uses Node.js 24 and npm 11.5.1 or later with OIDC. No npm secret is needed.

The workflow publishes the verified GitHub asset. An existing version must have the same SHA-512 integrity or the job fails. Both new and existing versions are installed from npm with Editor.js in a clean project to check integrity, version, JavaScript, CSS and TypeScript declarations. After the first successful OIDC publication, require 2FA and disallow token publishing in npm settings.

The `verify-npm` job waits up to five minutes for the exact release version to appear in the public registry, including time spent on requests. If it times out, re-run only the failed `verify-npm` job once the version is available. Do not publish again. An archive integrity mismatch stops verification immediately.

## Sync `dev` after a release

After publishing a release from `main`, bring its commits into `dev` through a pull request. Replace `vX.Y.Z` with the release tag.

```sh
git fetch origin
git switch -c sync/release-vX.Y.Z origin/dev
git merge --no-ff origin/main
git push -u origin sync/release-vX.Y.Z
```

Keep newer development changes when resolving conflicts. Verify that `package.json` and `package-lock.json` match the released version and that the install command in each README points to its tag.

Open a pull request into `dev` and wait for the four `dev` jobs to pass. Use **Create a merge commit** to preserve the release history from `main`. Verify the same checks on the resulting `dev` commit in GitHub Actions.
