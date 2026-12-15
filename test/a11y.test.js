import { expect } from "@esm-bundle/chai";
import { a11ySnapshot, emulateMedia, sendKeys } from "@web/test-runner-commands";
import "axe-core";
import "../toasty-toast.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Compare as text: diffing DOM elements on failure hangs the test runner
const expectFocus = (element) =>
	expect(document.activeElement.outerHTML).to.equal(element.outerHTML);

const TEMPLATE = `<template name="action">
	<strong data-field="title"></strong>
	<p data-field="message"></p>
	<button type="button" name="undo">Undo</button>
	<button type="button" name="close" aria-label="Close">&times;</button>
</template>`;

let toaster;
let trigger;

before(async () => {
	document.documentElement.lang = "en";
	document.title = "Toast accessibility";
	const link = document.createElement("link");
	link.rel = "stylesheet";
	link.href = new URL("../toasty-toast.css", import.meta.url).href;
	const loaded = new Promise((resolve, reject) => {
		link.onload = resolve;
		link.onerror = reject;
	});
	document.head.append(link);
	await loaded;
});

beforeEach(async () => {
	await emulateMedia({ reducedMotion: "no-preference" });
	document.documentElement.style.setProperty("--toasty-duration", "20ms");
	document.body.innerHTML = `<main><h1>Test</h1><button id="trigger">Trigger</button></main>
		<toasty-toaster vertical="bottom" horizontal="center">${TEMPLATE}</toasty-toaster>`;
	toaster = document.querySelector("toasty-toaster");
	trigger = document.querySelector("#trigger");
});

describe("accessibility", () => {
	it("has no axe violations", async () => {
		toaster.toast("Saved");
		toaster.toast({ template: "action", title: "Deleted", message: "One file" });
		await wait(60);
		const { violations } = await window.axe.run(toaster, {
			runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
		});
		expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`)).to.deep.equal([]);
	});

	it("is a polite live region before any toast is added", () => {
		expect(toaster.getAttribute("aria-live")).to.equal("polite");
	});

	it("exposes the message and a named close button", async () => {
		toaster.toast("Saved");
		const tree = JSON.stringify(await a11ySnapshot());
		expect(tree).to.include("Saved");
		expect(tree).to.match(/"role":"button"[^{}]*"name":"Close"/);
		expect(tree).to.include('"live":"polite"');
	});

	it("doesn't move focus when a toast appears", () => {
		trigger.focus();
		toaster.toast("Saved");
		expectFocus(trigger);
	});

	it("has close buttons of at least 24 by 24 pixels", async () => {
		const button = toaster.toast("Saved").querySelector("button");
		await wait(60);
		const { width, height } = button.getBoundingClientRect();
		expect(Math.min(width, height)).to.be.at.least(24);
	});

	it("shows a focus outline on the close button", async () => {
		const button = toaster.toast("Saved").querySelector("button");
		trigger.focus();
		await sendKeys({ press: "Tab" });
		expectFocus(button);
		expect(getComputedStyle(button).outlineStyle).to.not.equal("none");
	});

	for (const key of ["Enter", "Space"]) {
		it(`closes with ${key} and returns focus to where it came from`, async () => {
			const el = toaster.toast("Saved");
			trigger.focus();
			await sendKeys({ press: "Tab" });
			await sendKeys({ press: key });
			await wait(60);
			expect(el.isConnected).to.equal(false);
			expectFocus(trigger);
		});
	}

	it("returns focus past toasts that have already closed", async () => {
		toaster.toast("One");
		toaster.toast("Two");
		trigger.focus();
		await sendKeys({ press: "Tab" });
		await sendKeys({ press: "Tab" });
		toaster.closeToasts();
		await wait(60);
		expectFocus(trigger);
	});

	it("pauses the timeout while a button has keyboard focus", async () => {
		const el = toaster.toast({ message: "Saved", timeout: 0.3 });
		trigger.focus();
		await sendKeys({ press: "Tab" });
		await wait(450);
		expect(el.isConnected).to.equal(true);
		trigger.focus();
		await wait(450);
		expect(el.isConnected).to.equal(false);
	});

	it("doesn't animate with reduced motion", async () => {
		await emulateMedia({ reducedMotion: "reduce" });
		const el = toaster.toast("Saved");
		expect(el.getAnimations()).to.have.length(0);
		el.close();
		expect(el.isConnected).to.equal(false);
	});
});
