export interface TasknotesGanttSettings {
	/** Frontmatter tag that marks a note as a task (without leading #). */
	taskTag: string;
	/** Restrict scanning to this folder ("" = whole vault). */
	taskFolder: string;
	/** Comma-separated frontmatter fields tried in order for the bar start date. */
	startFields: string;
	/** Comma-separated frontmatter fields tried in order for the bar end date. */
	endFields: string;
	/** Fallback fields for the start date when none of startFields exist. */
	createdFields: string;
	/** Fallback fields for the end date of completed tasks. */
	completedFields: string;
	/** Status values (comma-separated, lowercase) treated as done. */
	doneStatuses: string;
	/** Status values (comma-separated, lowercase) treated as cancelled. */
	cancelledStatuses: string;
	/** Default zoom level of the timeline. */
	defaultZoom: ZoomLevel;
	/** Group rows by their first project link. */
	groupByProject: boolean;
	/** How many levels of sub-projects to follow below a parent note. */
	maxDepth: number;
	/** Include tasks whose status is done/cancelled. */
	showCompleted: boolean;
	/** In the parent-scoped view, also pull inline checkbox tasks from note bodies. */
	includeInlineTasks: boolean;
	/** Per-status color and bar pattern; wins over the TaskNotes status color. */
	statusStyles: StatusStyle[];
	/** Give statuses with no configured color their own color instead of plain gray. */
	autoColorStatuses: boolean;
}

export type BarPattern = "solid" | "striped" | "outline";

export interface StatusStyle {
	/** Status value as written in frontmatter (matched case-insensitively). */
	status: string;
	/** Hex color. */
	color: string;
	pattern: BarPattern;
}

export type ZoomLevel = "day" | "week" | "month";

export const ZOOM_PX_PER_DAY: Record<ZoomLevel, number> = {
	day: 36,
	week: 12,
	month: 4,
};

export const DEFAULT_SETTINGS: TasknotesGanttSettings = {
	taskTag: "task",
	taskFolder: "",
	startFields: "scheduled, scheduled date, start, startDate",
	endFields: "due, end, endDate, deadline",
	createdFields: "date created, created date, dateCreated, created",
	completedFields: "completedDate, completed, date modified, dateModified",
	doneStatuses: "done, complete, completed",
	cancelledStatuses: "cancelled, canceled, dropped",
	defaultZoom: "week",
	groupByProject: true,
	maxDepth: 3,
	showCompleted: true,
	includeInlineTasks: true,
	statusStyles: [],
	autoColorStatuses: true,
};

export function splitFieldList(value: string): string[] {
	return value
		.split(",")
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
}
