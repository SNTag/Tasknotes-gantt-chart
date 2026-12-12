import type { App } from "obsidian";
import { BarPattern, TasknotesGanttSettings } from "./settings";
import type { StatusKind } from "./tasks";
import { buildStatusColorMap } from "./tasknotesData";

export interface StatusAppearance {
	/** CSS color; undefined falls back to the stylesheet's per-kind default. */
	color?: string;
	pattern: BarPattern;
}

export type StatusAppearanceResolver = (status: string, kind: StatusKind) => StatusAppearance;

/**
 * Colors for statuses nobody configured a color for. Blue, green and red are
 * left out because in-progress, done and overdue already use them.
 */
const AUTO_PALETTE = [
	"var(--color-purple)",
	"var(--color-orange)",
	"var(--color-cyan)",
	"var(--color-pink)",
	"var(--color-yellow)",
];

/**
 * How a status looks, in order of precedence:
 *   1. a rule from the plugin's "Status appearance" settings
 *   2. the status color configured in TaskNotes
 *   3. for custom ("other") statuses, a stable auto color, when enabled
 *   4. the stylesheet default for the status kind
 */
export function buildStatusAppearance(
	app: App,
	settings: TasknotesGanttSettings
): StatusAppearanceResolver {
	const rules = new Map<string, StatusAppearance>();
	for (const rule of settings.statusStyles) {
		const key = rule.status.trim().toLowerCase();
		if (key) rules.set(key, { color: rule.color || undefined, pattern: rule.pattern ?? "solid" });
	}
	const tasknotesColors = buildStatusColorMap(app);

	return (status, kind) => {
		const key = status.trim().toLowerCase();
		const rule = rules.get(key);
		if (rule) return rule;
		const color = tasknotesColors.get(key);
		if (color) return { color, pattern: "solid" };
		if (settings.autoColorStatuses && kind === "other" && key) {
			return { color: AUTO_PALETTE[hash(key) % AUTO_PALETTE.length], pattern: "solid" };
		}
		return { pattern: "solid" };
	};
}

function hash(s: string): number {
	let h = 0;
	for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
	return h;
}

/** Style a timeline bar (or a settings preview bar) with a status appearance. */
export function applyBarAppearance(el: HTMLElement, look: StatusAppearance, fill?: string): void {
	const color = fill ?? look.color;
	if (look.pattern === "outline") {
		el.addClass("tg-bar-outline");
		if (color) el.style.borderColor = color;
		return;
	}
	if (color) {
		el.addClass("tg-bar-colored");
		el.style.backgroundColor = color;
	}
	if (look.pattern === "striped") el.addClass("tg-bar-striped");
}

/** Style a status pill with a status appearance. */
export function applyPillAppearance(el: HTMLElement, look: StatusAppearance): void {
	if (!look.color) return;
	el.addClass("tg-status-pill-colored");
	el.style.setProperty("--tg-pill-color", look.color);
	if (look.pattern === "outline") el.addClass("tg-pill-outline");
	if (look.pattern === "striped") el.addClass("tg-pill-striped");
}
