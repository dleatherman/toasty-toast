const isDismissed = (id) => {
	try {
		return localStorage.getItem(id) !== null;
	} catch {
		return false; // Storage can be blocked, e.g. by privacy settings
	}
};

const rememberDismissal = (id) => {
	try {
		localStorage.setItem(id, "true");
	} catch {}
};

const defaultContent = () => {
	const message = document.createElement("p");
	message.dataset.field = "message";

	const button = document.createElement("button");
	button.type = "button";
	button.name = "close";
	button.setAttribute("aria-label", "Close");
	button.textContent = "×";

	const content = document.createDocumentFragment();
	content.append(message, button);
	return content;
};

export class ToastyToast extends HTMLElement {
	static observedAttributes = ["timeout"];

	#open = false;
	#closing = false;
	#exitTimer;

	// Auto-close countdown, paused while the toast is hovered or focused
	#timer;
	#remaining = 0;
	#startedAt = 0;
	#hovered = false;
	#focused = false;

	constructor() {
		super();
		this.addEventListener("click", this.#onClick);
		this.addEventListener("pointerenter", () => {
			this.#hovered = true;
			this.#pauseTimer();
		});
		this.addEventListener("pointerleave", () => {
			this.#hovered = false;
			this.#resumeTimer();
		});
		this.addEventListener("focusin", () => {
			this.#focused = true;
			this.#pauseTimer();
		});
		this.addEventListener("focusout", (event) => {
			if (this.contains(event.relatedTarget)) return;
			this.#focused = false;
			this.#resumeTimer();
		});
	}

	connectedCallback() {
		if (this.#persistent && isDismissed(this.id)) {
			this.hidden = true;
			return;
		}
		this.show();
	}

	disconnectedCallback() {
		clearTimeout(this.#exitTimer);
		this.#stopTimer();
		this.#open = this.#closing = this.#hovered = this.#focused = false;
		this.removeAttribute("closing");
	}

	attributeChangedCallback() {
		if (this.#open && !this.#closing) this.#startTimer();
	}

	get #persistent() {
		return this.hasAttribute("persist") && this.id !== "";
	}

	show() {
		if (this.#open || !this.isConnected) return;
		this.#open = true;
		this.hidden = false;
		this.#startTimer();
		this.#emit("toasty-show");
	}

	/**
	 * Fill the matching [data-field] elements and/or change the timeout.
	 * Strings are inserted as text, never parsed as HTML.
	 */
	update(options = {}) {
		for (const field of this.querySelectorAll("[data-field]")) {
			const name = field.dataset.field;
			if (Object.hasOwn(options, name)) {
				field.replaceChildren(options[name] ?? "");
			}
		}
		// Replacing content can remove the focused element without a focusout
		if (this.#focused && !this.matches(":focus-within")) {
			this.#focused = false;
			this.#resumeTimer();
		}
		if (options.timeout !== undefined) {
			this.setAttribute("timeout", options.timeout);
		}
		return this;
	}

	/** Returns false if the toast isn't open or a listener cancelled the close. */
	close(reason = "api") {
		if (!this.#open || this.#closing) return false;
		if (!this.#emit("toasty-close", { reason }, true)) return false;

		this.#closing = true;
		this.#stopTimer();
		if (reason === "button" && this.#persistent) rememberDismissal(this.id);

		// Don't strand keyboard users when the focused button goes away
		if (this.matches(":focus-within")) {
			this.closest("toasty-toaster")?.returnFocus();
		}

		// Wait for whatever exit animation the CSS defines, if any
		this.setAttribute("closing", "");
		const durations = this.getAnimations()
			.map((animation) => animation.effect.getComputedTiming().endTime)
			.filter(Number.isFinite);
		const duration = Math.max(0, ...durations);
		if (duration === 0) this.remove();
		else this.#exitTimer = setTimeout(() => this.remove(), duration);
		return true;
	}

	// Names used before 0.1.0
	showToast() {
		this.show();
	}

	closeToast() {
		return this.close();
	}

	#onClick = (event) => {
		const name = event.target.closest("button[name]")?.name;
		if (!name || name === "close-all" || this.#closing) return;
		if (name === "close") this.close("button");
		else this.#emit("toasty-action", { name });
	};

	#emit(type, detail, cancelable = false) {
		return this.dispatchEvent(
			new CustomEvent(type, { bubbles: true, cancelable, detail }),
		);
	}

	#startTimer() {
		this.#stopTimer();
		const seconds = parseFloat(this.getAttribute("timeout"));
		if (!(seconds > 0)) return;
		this.#remaining = seconds * 1000;
		this.#resumeTimer();
	}

	#stopTimer() {
		this.#pauseTimer();
		this.#remaining = 0;
	}

	#pauseTimer() {
		if (this.#timer === undefined) return;
		clearTimeout(this.#timer);
		this.#timer = undefined;
		this.#remaining -= performance.now() - this.#startedAt;
		// Keep a paused countdown alive even if it was just about to fire
		this.#remaining = Math.max(1, this.#remaining);
	}

	#resumeTimer() {
		if (this.#timer !== undefined || this.#remaining <= 0) return;
		if (this.#hovered || this.#focused) return;
		this.#startedAt = performance.now();
		this.#timer = setTimeout(() => {
			this.#timer = undefined;
			this.#remaining = 0;
			this.close("timeout");
		}, this.#remaining);
	}
}

export class ToastyToaster extends HTMLElement {
	#focusOrigin;

	constructor() {
		super();
		this.addEventListener("focusin", ({ relatedTarget }) => {
			if (relatedTarget && !this.contains(relatedTarget)) {
				this.#focusOrigin = relatedTarget;
			}
		});
		this.addEventListener("click", (event) => {
			if (event.target.closest('button[name="close-all"]')) {
				this.closeToasts("button");
			}
		});
	}

	connectedCallback() {
		// Announce added toasts to screen readers
		if (!this.hasAttribute("aria-live")) this.setAttribute("aria-live", "polite");
	}

	get toasts() {
		return [...this.querySelectorAll("toasty-toast")];
	}

	/**
	 * Add a toast. Takes a message (string or Node), or an options object:
	 * { template, timeout, id, persist, ...fields }
	 */
	toast(options = {}) {
		if (typeof options === "string" || options instanceof Node) {
			options = { message: options };
		}

		const toast = document.createElement("toasty-toast");
		toast.append(this.#content(options.template));
		if (options.id) toast.id = options.id;
		toast.toggleAttribute("persist", Boolean(options.persist));
		toast.update(options);

		this.append(toast);
		// Already dismissed by the user: don't leave a hidden copy behind
		if (toast.hidden) toast.remove();
		return toast;
	}

	closeToasts(reason = "api") {
		this.toasts.forEach((toast) => toast.close(reason));
	}

	/** Move focus back to where it was before it entered the toaster. */
	returnFocus() {
		this.#focusOrigin?.focus({ preventScroll: true });
	}

	#content(name) {
		const template = this.querySelector(
			`template[name="${CSS.escape(name ?? "default")}"]`,
		);
		if (template) return document.importNode(template.content, true);
		if (name) throw new Error(`toasty-toaster: no <template name="${name}">`);
		return defaultContent();
	}
}

if (!customElements.get("toasty-toast")) {
	customElements.define("toasty-toast", ToastyToast);
}
if (!customElements.get("toasty-toaster")) {
	customElements.define("toasty-toaster", ToastyToaster);
}

/** Add a toast to the page's first toaster, creating one if there is none. */
export function toast(options) {
	let toaster = document.querySelector("toasty-toaster");
	if (!toaster) {
		toaster = document.createElement("toasty-toaster");
		toaster.setAttribute("vertical", "bottom");
		toaster.setAttribute("horizontal", "center");
		document.body.append(toaster);
	}
	return toaster.toast(options);
}
