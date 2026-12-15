# [toasty-toast](https://dleatherman.github.io/toasty-toast/)

Web components for toast messages. Write toasts in HTML, or add them from JavaScript.

## Installation

Choose one of these:

1. Install via [npm](https://www.npmjs.com/package/toasty-toast): `npm install toasty-toast`
2. Download the source manually from GitHub into your project.
3. Use a 3rd party CDN (not recommended for production use)

Include both the stylesheet and the script:

```html
<!-- Host yourself -->
<link rel="stylesheet" href="toasty-toast.css" />
<script type="module" src="toasty-toast.js"></script>
```

```html
<!-- 3rd party CDN, not recommended for production use -->
<link
	rel="stylesheet"
	href="https://www.unpkg.com/toasty-toast@0.1.0/toasty-toast.css"
/>
<script
	type="module"
	src="https://www.unpkg.com/toasty-toast@0.1.0/toasty-toast.js"
></script>
```

## Toasts in HTML

```html
<!-- vertical: top, bottom, center. horizontal: left, right, center -->
<toasty-toaster vertical="bottom" horizontal="center">
	<toasty-toast hidden>
		<p>Message</p>
		<button type="button" name="close" aria-label="Close">&times;</button>
	</toasty-toast>
	<!-- Disappears after 5 seconds -->
	<toasty-toast hidden timeout="5">
		<p>Message</p>
	</toasty-toast>
</toasty-toaster>
```

`hidden` keeps a toast out of sight until the script loads. It is then shown automatically.

| `<toasty-toast>` attribute | Effect                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `timeout`                  | Seconds until the toast closes. Pauses while the toast is hovered or focused. Omit it or use `0` to stay open.     |
| `persist`                  | With an `id`, once the user closes the toast it stays dismissed on later visits (saved in `localStorage`).         |

A `<button name="close">` closes its toast. A `<button name="close-all">` inside the toaster closes every toast.

## Toasts from JavaScript

```js
import { toast } from "toasty-toast";

toast("Saved");

const upload = toast({ message: "Uploading…" });
upload.update({ message: "Done", timeout: 3 });
upload.close();
```

`toast()` uses the first `<toasty-toaster>` on the page, or creates one at the bottom center. Include a toaster in your HTML so that screen readers reliably announce the first message. To pick a specific toaster, call the method on the element:

```js
document.querySelector("#alerts").toast("Saved");
```

| Option          | Effect                                                         |
| --------------- | -------------------------------------------------------------- |
| `message`       | Text, or a DOM node for rich content                           |
| `template`      | Name of the template to use                                    |
| `timeout`       | Seconds until the toast closes                                 |
| `id`, `persist` | Same as the attributes                                         |
| anything else   | Fills the template's `data-field` element with the same name   |

Strings are always inserted as text, never parsed as HTML.

### Templates

Put a named `<template>` in the toaster to control the markup:

```html
<toasty-toaster vertical="bottom" horizontal="center">
	<template name="deleted">
		<strong data-field="title"></strong>
		<p data-field="message"></p>
		<button type="button" name="undo">Undo</button>
		<button type="button" name="close" aria-label="Close">&times;</button>
	</template>
</toasty-toaster>
```

```js
toast({ template: "deleted", title: "Deleted", message: "report.pdf" });
```

A template named `default` replaces the built-in markup. `update()` also works on toasts written in HTML, as long as they have `data-field` elements.

### Events

Events fire on the toast and bubble, so you can listen on the toaster or the document.

| Event           | When                                                  | `event.detail`                                |
| --------------- | ----------------------------------------------------- | --------------------------------------------- |
| `toasty-show`   | A toast is shown                                      |                                               |
| `toasty-close`  | A toast is about to close. Cancel to keep it open.    | `reason`: `"button"`, `"timeout"` or `"api"`  |
| `toasty-action` | Any other named button in a toast is clicked          | `name`: the button's name                     |

```js
document.addEventListener("toasty-action", (event) => {
	if (event.detail.name === "undo") {
		restoreFile();
		event.target.close();
	}
});
```

## Styling

Toasts are in the light DOM, so your own CSS applies. These custom properties are also available:

| Property                | Default            |
| ----------------------- | ------------------ |
| `--toasty-background`   | white              |
| `--toasty-color`        | black              |
| `--toasty-border-color` | black              |
| `--toasty-radius`       | `.3rem`            |
| `--toasty-spacing`      | `1rem`             |
| `--toasty-gap`          | `--toasty-spacing` |
| `--toasty-duration`     | `.2s`              |
| `--toasty-z-index`      | `auto`             |

A toast has the `closing` attribute during its exit animation.

## Accessibility

- The toaster is a polite live region, so new and updated messages are announced without interrupting.
- Toasts never take focus when they appear. Closing a focused toast returns focus to where it was before.
- Timeouts pause on hover and focus, and animations are off when the user prefers reduced motion.
- Buttons are at least 24 by 24 pixels.

In your own templates, give icon-only buttons an `aria-label`. Avoid a `timeout` on toasts with actions or important information, since people may need more time to reach them.

## Upgrading to 0.1.0

- Dismissals are only remembered when a toast has both an `id` and `persist`. Add `persist` to toasts that relied on `id` alone.
- `id="static"` is no longer special and can be removed.
- Links no longer stretch to cover the whole toast.
- Toasts are spaced by the toaster's `padding` and `gap`, not by margins on each toast.
- Only the close button is positioned absolutely. Other buttons follow your markup.

## Development

`npm install`, then `npm test`. Tests run in your installed copy of Chrome.
