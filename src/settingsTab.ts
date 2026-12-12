import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type TasknotesGanttPlugin from "./main";
import { BarPattern, DEFAULT_SETTINGS, StatusStyle, ZoomLevel } from "./settings";
import { applyBarAppearance, applyPillAppearance } from "./statusStyle";
import { tasknotesStatuses } from "./tasknotesData";

export class TasknotesGanttSettingTab extends PluginSettingTab {
	private plugin: TasknotesGanttPlugin;

	constructor(app: App, plugin: TasknotesGanttPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Task tag")
			.setDesc("Frontmatter tag that marks a note as a task (without #).")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.taskTag)
					.setValue(this.plugin.settings.taskTag)
					.onChange(async (value) => {
						this.plugin.settings.taskTag = value.trim();
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Task folder")
			.setDesc("Only scan notes inside this folder. Leave empty to scan the whole vault.")
			.addText((text) =>
				text
					.setPlaceholder("e.g. Tasks")
					.setValue(this.plugin.settings.taskFolder)
					.onChange(async (value) => {
						this.plugin.settings.taskFolder = value.trim();
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl).setName("Date fields").setHeading();

		const fieldSetting = (
			name: string,
			desc: string,
			key: "startFields" | "endFields" | "createdFields" | "completedFields"
		) => {
			new Setting(containerEl)
				.setName(name)
				.setDesc(desc + " Comma-separated frontmatter keys, tried in order.")
				.addText((text) =>
					text
						.setPlaceholder(DEFAULT_SETTINGS[key])
						.setValue(this.plugin.settings[key])
						.onChange(async (value) => {
							this.plugin.settings[key] = value;
							await this.plugin.saveSettings();
						})
				);
		};

		fieldSetting("Start date fields", "Where a task's bar begins.", "startFields");
		fieldSetting("End date fields", "Where a task's bar ends (e.g. due date).", "endFields");
		fieldSetting(
			"Created date fields",
			"Fallback start when no start date is set.",
			"createdFields"
		);
		fieldSetting(
			"Completed date fields",
			"Fallback end for done tasks with no end date.",
			"completedFields"
		);

		new Setting(containerEl).setName("Statuses").setHeading();

		new Setting(containerEl)
			.setName("Done statuses")
			.setDesc("Comma-separated status values treated as done.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.doneStatuses)
					.setValue(this.plugin.settings.doneStatuses)
					.onChange(async (value) => {
						this.plugin.settings.doneStatuses = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Cancelled statuses")
			.setDesc("Comma-separated status values treated as cancelled.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.cancelledStatuses)
					.setValue(this.plugin.settings.cancelledStatuses)
					.onChange(async (value) => {
						this.plugin.settings.cancelledStatuses = value;
						await this.plugin.saveSettings();
					})
			);

		this.displayStatusAppearance(containerEl);

		new Setting(containerEl).setName("View defaults").setHeading();

		new Setting(containerEl)
			.setName("Default zoom")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ day: "Day", week: "Week", month: "Month" })
					.setValue(this.plugin.settings.defaultZoom)
					.onChange(async (value) => {
						this.plugin.settings.defaultZoom = value as ZoomLevel;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Sub-project depth")
			.setDesc(
				"When the chart is scoped to a parent note, how many levels of sub-projects to follow."
			)
			.addSlider((slider) =>
				slider
					.setLimits(1, 6, 1)
					.setDynamicTooltip()
					.setValue(this.plugin.settings.maxDepth)
					.onChange(async (value) => {
						this.plugin.settings.maxDepth = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Group by project")
			.setDesc("Group rows under their first linked project.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.groupByProject).onChange(async (value) => {
					this.plugin.settings.groupByProject = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Show completed tasks")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showCompleted).onChange(async (value) => {
					this.plugin.settings.showCompleted = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Include inline checkbox tasks")
			.setDesc(
				"In the parent-scoped view, also chart inline '- [ ]' tasks found in note bodies. " +
					"Dates use Dataview inline fields (e.g. [scheduled:: 2026-06-20] [due:: 2026-06-25]); " +
					"only tasks with a scheduled/start date are shown."
			)
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.includeInlineTasks).onChange(async (value) => {
					this.plugin.settings.includeInlineTasks = value;
					await this.plugin.saveSettings();
				})
			);
	}

	/** Per-status color and bar pattern rules, with a live preview of each. */
	private displayStatusAppearance(containerEl: HTMLElement): void {
		const settings = this.plugin.settings;
		new Setting(containerEl)
			.setName("Status appearance")
			.setDesc(
				"Give a status its own color and bar pattern. A rule here wins over the status color set in TaskNotes."
			)
			.setHeading();

		new Setting(containerEl)
			.setName("Auto-color custom statuses")
			.setDesc(
				"Statuses with no color from a rule or from TaskNotes get a distinct color of their own instead of plain gray."
			)
			.addToggle((toggle) =>
				toggle.setValue(settings.autoColorStatuses).onChange(async (value) => {
					settings.autoColorStatuses = value;
					await this.plugin.saveSettings();
				})
			);

		const patterns: Record<BarPattern, string> = {
			solid: "Solid",
			striped: "Striped",
			outline: "Outline",
		};

		settings.statusStyles.forEach((rule, index) => {
			const setting = new Setting(containerEl).setClass("tg-status-rule");
			const preview = setting.nameEl.createDiv({ cls: "tg-status-preview" });
			const drawPreview = () => {
				preview.empty();
				const bar = preview.createDiv({ cls: "tg-bar tg-status-other tg-preview-bar" });
				applyBarAppearance(bar, rule);
				const pill = preview.createSpan({
					cls: "tg-status-pill tg-status-other",
					text: rule.status || "status",
				});
				applyPillAppearance(pill, rule);
			};
			drawPreview();

			const save = async () => {
				drawPreview();
				await this.plugin.saveSettings();
			};
			setting
				.addText((text) =>
					text
						.setPlaceholder("status value")
						.setValue(rule.status)
						.onChange(async (value) => {
							rule.status = value.trim();
							await save();
						})
				)
				.addColorPicker((picker) =>
					picker.setValue(rule.color).onChange(async (value) => {
						rule.color = value;
						await save();
					})
				)
				.addDropdown((dropdown) =>
					dropdown
						.addOptions(patterns)
						.setValue(rule.pattern)
						.onChange(async (value) => {
							rule.pattern = value as BarPattern;
							await save();
						})
				)
				.addExtraButton((button) =>
					button
						.setIcon("trash")
						.setTooltip("Remove")
						.onClick(async () => {
							settings.statusStyles.splice(index, 1);
							await this.plugin.saveSettings();
							this.display();
						})
				);
		});

		new Setting(containerEl)
			.addButton((button) =>
				button.setButtonText("Add status").onClick(async () => {
					settings.statusStyles.push({ status: "", color: "#8a5cf5", pattern: "solid" });
					await this.plugin.saveSettings();
					this.display();
				})
			)
			.addButton((button) =>
				button
					.setButtonText("Add statuses from TaskNotes")
					.setTooltip("Adds a rule for each TaskNotes status that doesn't have one yet, starting from its TaskNotes color.")
					.onClick(async () => {
						const have = new Set(settings.statusStyles.map((r) => r.status.toLowerCase()));
						const added: StatusStyle[] = tasknotesStatuses(this.app)
							.filter((st) => !have.has(st.value.toLowerCase()))
							.map((st) => ({
								status: st.value,
								color: st.color ?? "#888888",
								pattern: "solid" as BarPattern,
							}));
						if (added.length === 0) {
							new Notice("No new TaskNotes statuses to add.");
							return;
						}
						settings.statusStyles.push(...added);
						await this.plugin.saveSettings();
						this.display();
					})
			);
	}
}
