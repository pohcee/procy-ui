/**
 * Typing on phone keyboards. Android keyboards don't say which key was pressed (keydown gives 229): the text arrives
 * in the input field, often as a "composition" that xterm.js holds back until the word is finished. In a shell every
 * letter must arrive at once (Tab completion, passwords, vim, Ctrl+C), so this compares the field before and after
 * each change and sends the difference. Real key presses (hardware keyboards, most of iOS) don't reach the field:
 * characters are sent from here, everything else by xterm.js.
 *
 * Chinese, Japanese and Korean keyboards need the composition, so there xterm.js keeps handling it.
 */
import { inputDelta } from './terminalKeys.ts';

export interface PhoneInputHooks {
	/** Typed text, with deletions as the Delete character. */
	send(data: string): void;
	/** Several lines that arrived at once (a keyboard's clipboard button). */
	paste(text: string): void;
	/** A sticky Ctrl or Alt is waiting for the next letter. */
	sticky(): boolean;
}

/** Something to delete, so that Backspace always changes the field. Line breaks don't trigger a keyboard's own edits. */
const PAD = '\n\n\n';

export const composesText = (languages: readonly string[]): boolean => languages.some(l => /^(zh|ja|ko)\b/i.test(l));

export class PhoneInput {
	private readonly host: HTMLElement;
	private readonly field: HTMLTextAreaElement;
	private readonly hooks: PhoneInputHooks;
	private readonly keepComposition: boolean;
	private sent = '';
	private composing = false;
	/** xterm.js already sent this character with the key press, and the field's event follows. */
	private pressed = false;
	/** The last key was an accent on its own (^, ´): the next one is combined with it, by xterm.js. */
	private dead = false;
	private readonly off: (() => void)[] = [];

	constructor(host: HTMLElement, field: HTMLTextAreaElement, hooks: PhoneInputHooks, languages: readonly string[] = navigator.languages) {
		this.host = host;
		this.field = field;
		this.hooks = hooks;
		this.keepComposition = composesText(languages);
		field.setAttribute('autocomplete', 'off');
		// On the way down to the field, before xterm.js sees the event.
		this.on('keydown', e => this.keydown(e as KeyboardEvent));
		this.on('compositionstart', (e) => {
			this.composing = true;
			// xterm.js empties the field at times; what is in it now isn't news.
			this.sent = this.field.value;
			if (!this.keepComposition) e.stopPropagation();
		});
		this.on('compositionupdate', (e) => {
			if (!this.keepComposition) e.stopPropagation();
		});
		this.on('compositionend', (e) => {
			this.composing = false;
			if (this.keepComposition) return;
			e.stopPropagation();
			setTimeout(() => this.settle(), 0);
		});
		this.on('input', e => this.input(e as InputEvent));
		this.on('keypress', () => {
			this.pressed = true;
			// Not every key press changes the field.
			setTimeout(() => {
				this.pressed = false;
			}, 0);
		});
		// Leaving the field made xterm.js empty it. Filled at once: later could be in the middle of a word.
		this.on('focusin', () => {
			this.composing = false;
			this.reset();
		});
		this.reset();
	}

	dispose(): void {
		this.off.forEach(fn => fn());
	}

	private on(type: string, fn: (e: Event) => void): void {
		this.host.addEventListener(type, fn, true);
		this.off.push(() => this.host.removeEventListener(type, fn, true));
	}

	private keydown(e: KeyboardEvent): void {
		this.pressed = false;
		if (e.isComposing || e.keyCode === 229) {
			// Without the composition xterm.js would look for the text in the field by itself, and send it twice.
			if (!this.keepComposition) e.stopPropagation();
			return;
		}
		const modified = e.ctrlKey || e.altKey || e.metaKey;
		const character = !!e.key && Array.from(e.key).length === 1;
		if (!this.keepComposition && character && !modified && !this.dead) {
			// xterm.js stops the letters a-z here too, but lets space and capitals go on into the field. On an iPhone
			// they arrive there so late that they look like something new, and were sent twice.
			e.preventDefault();
			e.stopPropagation();
			this.hooks.send(e.key);
			return;
		}
		// Shift may be pressed between the accent and its letter.
		if (e.key === 'Dead') this.dead = true;
		else if (character) this.dead = false;
		// Another key: xterm.js sends it, and may empty the field.
		setTimeout(() => {
			if (!this.composing) this.reset();
		}, 0);
	}

	private input(e: InputEvent): void {
		if (this.keepComposition) {
			if (!this.hooks.sticky() || !e.data) return;
			e.stopPropagation();
			this.hooks.send(Array.from(e.data).at(-1)!);
			this.reset();
			return;
		}
		e.stopPropagation();
		if (this.pressed) {
			this.pressed = false;
			this.reset();
			return;
		}
		const sticky = this.hooks.sticky();
		this.settle();
		if (sticky) this.reset();
	}

	/** Sends what changed since the last time. */
	private settle(): void {
		const now = this.field.value;
		const { deletes, text } = inputDelta(this.sent, now);
		this.sent = now;
		if (deletes) this.hooks.send('\x7f'.repeat(deletes));
		if (text) {
			const typed = text.replace(/\r?\n/g, '\r');
			if (typed.length > 1 && typed.includes('\r')) this.hooks.paste(text);
			else this.hooks.send(typed);
		}
		if (!this.composing) this.reset();
	}

	private reset(): void {
		if (this.keepComposition) return;
		if (this.field.value !== PAD) this.field.value = PAD;
		this.field.setSelectionRange(PAD.length, PAD.length);
		this.sent = PAD;
	}
}
