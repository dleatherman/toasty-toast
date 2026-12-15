import { expect } from "@esm-bundle/chai";
import { toast } from "../toasty-toast.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const mount = (content = "") => {
	document.body.innerHTML = `<toasty-toaster vertical="bottom" horizontal="center">${content}</toasty-toaster>`;
	return document.querySelector("toasty-toaster");
};

const record = (target, type) => {
	const events = [];
	target.addEventListener(type, (event) => events.push(event.detail));
	return events;
};

const CLOSE = '<button name="close">x</button>';

before(async () => {
	const link = document.createElement("link");
	link.rel = "stylesheet";
	link.href = new URL("../toasty-toast.css", import.meta.url).href;
	const loaded = new Promise((resolve, reject) => {
		link.onload = resolve;
		link.onerror = reject;
	});
	document.head.append(link);
	await loaded;
	document.documentElement.style.setProperty("--toasty-duration", "20ms");
});

beforeEach(() => {
	localStorage.clear();
	document.body.replaceChildren();
});

describe("markup toasts", () => {
	it("shows hidden toasts and closes them with the button", async () => {
		const toaster = mount(`<toasty-toast hidden><p>Hi</p>${CLOSE}</toasty-toast>`);
		const [el] = toaster.toasts;
		expect(el.hidden).to.equal(false);
		el.querySelector("button").click();
		expect(el.hasAttribute("closing")).to.equal(true);
		await wait(60);
		expect(toaster.toasts).to.have.length(0);
	});

	it("closes every toast, including ones added later", async () => {
		const toaster = mount('<button name="close-all">All</button><toasty-toast></toasty-toast>');
		const button = toaster.querySelector("button");
		toaster.toast("Later");
		expect(getComputedStyle(button).display).to.not.equal("none");
		button.click();
		await wait(60);
		expect(toaster.toasts).to.have.length(0);
		expect(getComputedStyle(button).display).to.equal("none");
		expect(toaster.toast("Again").checkVisibility()).to.equal(true);
	});
});

describe("dynamic toasts", () => {
	it("creates a toaster when there is none, then reuses it", () => {
		toast("One");
		toast("Two");
		expect(document.querySelectorAll("toasty-toaster")).to.have.length(1);
		expect(document.querySelectorAll("toasty-toast")).to.have.length(2);
	});

	it("has a working close button", async () => {
		const el = mount().toast("Hi");
		el.querySelector('[name="close"]').click();
		await wait(60);
		expect(el.isConnected).to.equal(false);
	});

	it("inserts strings as text and accepts nodes", () => {
		const toaster = mount();
		const el = toaster.toast("<img src=x>");
		expect(el.querySelector("img")).to.equal(null);
		expect(el.querySelector("p").textContent).to.equal("<img src=x>");

		const link = document.createElement("a");
		expect(toaster.toast(link).contains(link)).to.equal(true);
	});

	it("fills and updates template fields", () => {
		const toaster = mount(
			'<template name="rich"><b data-field="title"></b><p data-field="message"></p></template>',
		);
		const el = toaster.toast({ template: "rich", title: "T", message: "M" });
		el.update({ message: 2 });
		expect(el.querySelector("b").textContent).to.equal("T");
		expect(el.querySelector("p").textContent).to.equal("2");
		el.update({ title: null });
		expect(el.querySelector("b").textContent).to.equal("");
	});

	it("uses a default template and rejects unknown ones", () => {
		const toaster = mount('<template name="default"><i data-field="message"></i></template>');
		expect(toaster.toast("Hi").querySelector("i").textContent).to.equal("Hi");
		expect(() => toaster.toast({ template: "nope" })).to.throw("nope");
	});
});

describe("timeouts", () => {
	it("supports fractions of a second", async () => {
		const el = mount().toast({ message: "Hi", timeout: 0.1 });
		await wait(40);
		expect(el.isConnected).to.equal(true);
		await wait(160);
		expect(el.isConnected).to.equal(false);
	});

	it("can be started and stopped with update()", async () => {
		const toaster = mount();
		const started = toaster.toast("Hi").update({ timeout: 0.05 });
		const stopped = toaster.toast({ timeout: 0.05 }).update({ timeout: 0 });
		await wait(160);
		expect(started.isConnected).to.equal(false);
		expect(stopped.isConnected).to.equal(true);
	});

	for (const [enter, leave] of [
		["pointerenter", "pointerleave"],
		["focusin", "focusout"],
	]) {
		it(`pauses between ${enter} and ${leave}`, async () => {
			const el = mount().toast({ message: "Hi", timeout: 0.05 });
			el.dispatchEvent(new Event(enter));
			await wait(120);
			expect(el.isConnected).to.equal(true);
			el.dispatchEvent(new Event(leave));
			await wait(160);
			expect(el.isConnected).to.equal(false);
		});
	}

	it("doesn't fire after the toast is removed", async () => {
		const toaster = mount();
		const closes = record(document, "toasty-close");
		toaster.toast({ timeout: 0.05 }).remove();
		await wait(100);
		expect(closes).to.have.length(0);
	});
});

describe("events", () => {
	it("reports why a toast closed", async () => {
		const toaster = mount();
		const closes = record(toaster, "toasty-close");
		toaster.toast("a").close();
		toaster.toast("b").querySelector("button").click();
		toaster.toast({ timeout: 0.03 });
		await wait(80);
		expect(closes.map((d) => d.reason)).to.deep.equal(["api", "button", "timeout"]);
	});

	it("can cancel a close", () => {
		const el = mount().toast({ id: "keep", persist: true });
		el.addEventListener("toasty-close", (event) => event.preventDefault());
		el.querySelector("button").click();
		expect(el.hasAttribute("closing")).to.equal(false);
		expect(localStorage.length).to.equal(0);
	});

	it("emits named actions and show", () => {
		const toaster = mount('<template name="u"><button name="undo"><b>Undo</b></button></template>');
		const actions = record(toaster, "toasty-action");
		const shows = record(toaster, "toasty-show");
		toaster.toast({ template: "u" }).querySelector("b").click();
		expect(actions).to.deep.equal([{ name: "undo" }]);
		expect(shows).to.have.length(1);
	});
});

describe("persistence", () => {
	const reshow = (attrs) =>
		mount(`<toasty-toast hidden ${attrs}>${CLOSE}</toasty-toast>`).toasts[0];

	it("is off without both persist and id", () => {
		for (const attrs of ["", 'id="a"', "persist"]) {
			reshow(attrs).querySelector("button").click();
			expect(reshow(attrs).hidden, attrs).to.equal(false);
		}
		expect(localStorage.length).to.equal(0);
	});

	it("remembers a user's dismissal", () => {
		reshow('id="a" persist').querySelector("button").click();
		expect(reshow('id="a" persist').hidden).to.equal(true);

		const toaster = mount();
		toaster.toast({ id: "a", persist: true });
		expect(toaster.toasts).to.have.length(0);
	});

	it("ignores timeouts and close()", async () => {
		reshow('id="a" persist').close();
		reshow('id="a" persist timeout="0.03"');
		await wait(80);
		expect(reshow('id="a" persist').hidden).to.equal(false);
	});
});

describe("styles", () => {
	it("only positions the close button absolutely", () => {
		const toaster = mount(`<toasty-toast><button name="undo">Undo</button>${CLOSE}</toasty-toast>`);
		const position = (name) =>
			getComputedStyle(toaster.querySelector(`[name="${name}"]`)).position;
		expect(position("undo")).to.equal("static");
		expect(position("close")).to.equal("absolute");
	});
});
