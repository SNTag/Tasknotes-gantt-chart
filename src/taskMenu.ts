import {
	App,
	FuzzyMatch,
	FuzzySuggestModal,
	Menu,
	MenuItem,
	Modal,
	Notice,
	Setting,
	TFile,
	moment,
} from "obsidian";
import { TasknotesGanttSettings, splitFieldList } from "./settings";
import type { GanttTask } from "./tasks";
import {
	ChoiceOption,
	tasknotesField,
	tasknotesPriorities,
	tasknotesStatuses,
} from "./tasknotesData";

/**
 * Right-click menu for a task: change its status, priority, scheduled/due
 * dates or any other frontmatter property, writing the same keys TaskNotes
 * uses.
 */
export function showTaskMenu(
	app: App,
	settings: TasknotesGanttSettings,
	task: GanttTask,
	evt: MouseEvent
): void {
	const menu = new Menu();

	if (task.kind === "inline") {
		// Inline checkbox tasks live in a note body, not in frontmatter.
		addOpenItems(menu, app, task);
		menu.showAtMouseEvent(evt);
		return;
	}

	const file = task.file;
	const fm = app.metadataCache.getFileCache(file)?.frontmatter ?? {};
	const recurring = fm[tasknotesField(app, "recurrence")] != null;

	let statuses = statusOptions(app, settings, task.status);
	// Like TaskNotes, recurring tasks are completed per occurrence, not by status.
	if (recurring) statuses = statuses.filter((s) => !s.isCompleted || sameValue(s.value, task.status));
	addChoiceItem(menu, app, {
		title: `Status: ${task.status || "none"}`,
		icon: "circle-dot",
		options: statuses,
		current: task.status,
		onPick: (opt) => void setStatus(app, settings, file, opt),
	});

	const priorities = priorityOptions(app, task.priority);
	addChoiceItem(menu, app, {
		title: `Priority: ${task.priority || "none"}`,
		icon: "flag",
		options: priorities,
		current: task.priority,
		onPick: (opt) => void setField(app, file, tasknotesField(app, "priority"), opt.value || null),
	});

	menu.addSeparator();
	for (const [field, label, icon] of [
		["scheduled", "Scheduled", "calendar-clock"],
		["due", "Due", "calendar-check"],
	] as const) {
		const key = tasknotesField(app, field);
		const current = fm[key] != null ? String(fm[key]) : "";
		menu.addItem((item) =>
			item
				.setTitle(`${label}: ${current ? current.slice(0, 10) : "not set"}`)
				.setIcon(icon)
				.onClick(() =>
					new DateModal(app, `${label} date`, current, (value) =>
						void setField(app, file, key, value)
					).open()
				)
		);
	}

	menu.addItem((item) =>
		item
			.setTitle("Edit properties…")
			.setIcon("pencil")
			.onClick(() => new PropertiesModal(app, file).open())
	);

	menu.addSeparator();
	addOpenItems(menu, app, task);
	menu.showAtMouseEvent(evt);
}

function addOpenItems(menu: Menu, app: App, task: GanttTask): void {
	const open = (newTab: boolean) => {
		if (task.kind === "inline" && task.line != null) {
			void app.workspace.getLeaf(newTab).openFile(task.file, { eState: { line: task.line } });
		} else {
			void app.workspace.openLinkText(task.file.path, "", newTab);
		}
	};
	menu.addItem((item) => item.setTitle("Open note").setIcon("file").onClick(() => open(false)));
	menu.addItem((item) =>
		item.setTitle("Open in new tab").setIcon("file-plus").onClick(() => open(true))
	);
}

// ── Choices ──────────────────────────────────────────────────────────────────

function sameValue(a: string, b: string): boolean {
	return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** TaskNotes statuses, or a sensible list built from the plugin settings. */
function statusOptions(app: App, settings: TasknotesGanttSettings, current: string): ChoiceOption[] {
	const done = splitFieldList(settings.doneStatuses);
	const options = tasknotesStatuses(app);
	if (options.length === 0) {
		const fallback = [
			"open",
			"in-progress",
			...settings.statusStyles.map((s) => s.status),
			done[0] ?? "done",
			splitFieldList(settings.cancelledStatuses)[0] ?? "cancelled",
		];
		for (const value of fallback) {
			if (value.trim() && !options.some((o) => sameValue(o.value, value))) {
				options.push({ value: value.trim(), label: value.trim() });
			}
		}
	}
	for (const opt of options) {
		if (!opt.isCompleted) opt.isCompleted = done.some((d) => sameValue(d, opt.value));
	}
	if (current && !options.some((o) => sameValue(o.value, current))) {
		options.push({ value: current, label: current });
	}
	return options;
}

function priorityOptions(app: App, current: string): ChoiceOption[] {
	const options = tasknotesPriorities(app);
	if (options.length === 0) {
		for (const value of ["high", "normal", "low"]) options.push({ value, label: value });
		options.push({ value: "", label: "(clear)" });
	}
	if (current && !options.some((o) => sameValue(o.value, current))) {
		options.push({ value: current, label: current });
	}
	return options;
}

interface ChoiceItem {
	title: string;
	icon: string;
	options: ChoiceOption[];
	current: string;
	onPick: (opt: ChoiceOption) => void;
}

/**
 * A menu entry with a submenu of choices. `setSubmenu` exists at runtime but
 * isn't in Obsidian's public typings, so fall back to a picker without it.
 */
function addChoiceItem(menu: Menu, app: App, choice: ChoiceItem): void {
	menu.addItem((item) => {
		item.setTitle(choice.title).setIcon(choice.icon);
		const withSubmenu = item as MenuItem & { setSubmenu?: () => Menu };
		if (typeof withSubmenu.setSubmenu === "function") {
			const sub = withSubmenu.setSubmenu();
			for (const opt of choice.options) {
				sub.addItem((subItem) =>
					subItem
						.setTitle(opt.label)
						.setChecked(sameValue(opt.value, choice.current))
						.onClick(() => choice.onPick(opt))
				);
			}
		} else {
			item.onClick(() => new ChoiceModal(app, choice).open());
		}
	});
}

class ChoiceModal extends FuzzySuggestModal<ChoiceOption> {
	constructor(app: App, private choice: ChoiceItem) {
		super(app);
		this.setPlaceholder(choice.title);
	}

	getItems(): ChoiceOption[] {
		return this.choice.options;
	}

	getItemText(item: ChoiceOption): string {
		return item.label;
	}

	renderSuggestion(match: FuzzyMatch<ChoiceOption>, el: HTMLElement): void {
		if (match.item.color) {
			const dot = el.createSpan({ cls: "tg-choice-dot" });
			dot.style.background = match.item.color;
		}
		super.renderSuggestion(match, el);
		if (sameValue(match.item.value, this.choice.current)) el.createSpan({ text: " ✓" });
	}

	onChooseItem(item: ChoiceOption): void {
		this.choice.onPick(item);
	}
}

// ── Writes ───────────────────────────────────────────────────────────────────

/** Set `dateModified` the way TaskNotes does, but only if the note already tracks it. */
function touchModified(app: App, fm: Record<string, unknown>): void {
	const key = tasknotesField(app, "dateModified");
	if (key in fm) fm[key] = moment().format();
}

async function setField(app: App, file: TFile, key: string, value: string | null): Promise<void> {
	try {
		await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			if (value == null || value === "") delete fm[key];
			else fm[key] = value;
			touchModified(app, fm);
		});
	} catch (err) {
		new Notice(`TaskNotes Gantt: couldn't update ${file.basename}: ${String(err)}`);
	}
}

/** Change status; completing sets `completedDate`, reopening clears it (as TaskNotes does). */
async function setStatus(
	app: App,
	settings: TasknotesGanttSettings,
	file: TFile,
	opt: ChoiceOption
): Promise<void> {
	const statusKey = tasknotesField(app, "status");
	const completedKey = tasknotesField(app, "completedDate");
	try {
		await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			fm[statusKey] = opt.value;
			if (opt.isCompleted) {
				if (!fm[completedKey]) fm[completedKey] = moment().format("YYYY-MM-DD");
			} else if (completedKey in fm) {
				delete fm[completedKey];
			}
			touchModified(app, fm);
		});
	} catch (err) {
		new Notice(`TaskNotes Gantt: couldn't update ${file.basename}: ${String(err)}`);
	}
}

// ── Modals ───────────────────────────────────────────────────────────────────

/** Pick a date, keeping any time part (`2026-06-04T10:00`) the value already had. */
class DateModal extends Modal {
	constructor(
		app: App,
		private label: string,
		private current: string,
		private onSave: (value: string | null) => void
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.label);
		const datePart = this.current.slice(0, 10);
		const timePart = /^\d{4}-\d{2}-\d{2}T/.test(this.current) ? this.current.slice(10) : "";
		let value = /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : "";

		const input = this.contentEl.createEl("input", { type: "date", cls: "tg-date-input" });
		input.value = value;
		input.addEventListener("input", () => (value = input.value));
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") save();
		});
		const save = () => {
			if (!value) return;
			this.onSave(value + timePart);
			this.close();
		};

		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Save").setCta().onClick(save))
			.addButton((b) =>
				b
					.setButtonText("Clear")
					.setWarning()
					.onClick(() => {
						this.onSave(null);
						this.close();
					})
			)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
		window.setTimeout(() => input.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

type Scalar = string | number | boolean | null;

function isScalar(v: unknown): v is Scalar {
	return v === null || ["string", "number", "boolean"].includes(typeof v);
}

/**
 * Edit a note's single-value frontmatter properties. List properties
 * (projects, contexts, tags…) are shown but edited in the note itself.
 */
class PropertiesModal extends Modal {
	private edits = new Map<string, string>();

	constructor(app: App, private file: TFile) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(`Properties: ${this.file.basename}`);
		const fm = this.app.metadataCache.getFileCache(this.file)?.frontmatter ?? {};
		const { contentEl } = this;
		contentEl.addClass("tg-props-modal");

		for (const [key, value] of Object.entries(fm)) {
			if (key === "position") continue;
			const setting = new Setting(contentEl).setName(key);
			if (isScalar(value)) {
				setting.addText((t) =>
					t.setValue(value == null ? "" : String(value)).onChange((v) => this.edits.set(key, v))
				);
			} else {
				setting.setDesc(Array.isArray(value) ? value.map(String).join(", ") : JSON.stringify(value));
				setting.descEl.addClass("tg-props-readonly");
			}
		}

		let newKey = "";
		let newValue = "";
		new Setting(contentEl)
			.setName("Add property")
			.addText((t) => t.setPlaceholder("name").onChange((v) => (newKey = v.trim())))
			.addText((t) => t.setPlaceholder("value").onChange((v) => (newValue = v)));

		contentEl.createDiv({
			cls: "setting-item-description",
			text: "Emptying a value removes that property. Lists are edited in the note.",
		});

		new Setting(contentEl)
			.addButton((b) =>
				b
					.setButtonText("Save")
					.setCta()
					.onClick(async () => {
						if (newKey) this.edits.set(newKey, newValue);
						await this.save(fm);
						this.close();
					})
			)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
	}

	private async save(original: Record<string, unknown>): Promise<void> {
		if (this.edits.size === 0) return;
		try {
			await this.app.fileManager.processFrontMatter(this.file, (fm: Record<string, unknown>) => {
				for (const [key, raw] of this.edits) {
					if (raw.trim() === "") {
						delete fm[key];
						continue;
					}
					fm[key] = coerce(raw, original[key]);
				}
				touchModified(this.app, fm);
			});
		} catch (err) {
			new Notice(`TaskNotes Gantt: couldn't update ${this.file.basename}: ${String(err)}`);
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Keep a property's original type where the new text allows it. */
function coerce(raw: string, original: unknown): Scalar {
	const text = raw.trim();
	if (typeof original === "number" && text !== "" && !isNaN(Number(text))) return Number(text);
	if (typeof original === "boolean" && /^(true|false)$/i.test(text)) return text.toLowerCase() === "true";
	return raw;
}
