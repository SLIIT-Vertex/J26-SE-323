/**
 * Rules for Nimo's Light Garden (tenths), free of React. The server scores every answer; these
 * only read the task and turn what the child did (where Nimo landed, how many parts are lit, which
 * chips were tapped) into the answer it expects.
 */

import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";

export const LIGHT_AREA_ID = "G5-AREA-MAT-15";
export const READ_SKILL_ID = "G5-MAT-DECIMAL-READ-01";
export const SHADE_SKILL_ID = "G5-MAT-DECIMAL-SHADE-01";
export const TO_DECIMAL_SKILL_ID = "G5-MAT-TENTHS-TO-DECIMAL-01";
export const TO_FRACTION_SKILL_ID = "G5-MAT-DECIMAL-TO-TENTHS-01";

/** The light path's three kinds; shading is the last fallback. */
export const MISSION_SKILLS = [
	TO_DECIMAL_SKILL_ID,
	TO_FRACTION_SKILL_ID,
	READ_SKILL_ID,
] as const;

/** A random path kind first (never the last one's), then the rest, then shading. */
export function missionOrder(
	previous: string | null,
	random: () => number = Math.random,
): string[] {
	const choices = MISSION_SKILLS.filter((skill) => skill !== previous);
	const first =
		choices[Math.floor(random() * choices.length)] ?? TO_DECIMAL_SKILL_ID;
	const rest = MISSION_SKILLS.filter(
		(skill) => skill !== first && skill !== previous,
	);
	return [
		first,
		...rest,
		...(previous && previous !== first ? [previous] : []),
		SHADE_SKILL_ID,
	];
}

export type LightKind = "read" | "toDecimal" | "toFraction" | "shade";

export type Reading = { id: string; label: string; digit: number };

export type LightTask = {
	kind: LightKind;
	/** The tenths asked for: 7 for 7/10, 0.7, or "light 7 parts". */
	tenths: number;
	/** Reading: the decimals waiting for a reading, and the readings, in the server's order. */
	digits: number[];
	readings: Reading[];
	representation: "rectangle" | "circle";
};

const KINDS: Record<string, LightKind> = {
	decimal_reading_match: "read",
	tenths_fraction_to_decimal: "toDecimal",
	decimal_to_tenths_fraction: "toFraction",
	decimal_tenths_shading: "shade",
};

/** reading-7 → 7 */
const readingDigit = (id: string) => Number(id.split("-").at(-1)) || 0;

export function readTask(game: Record<string, unknown> | undefined): LightTask {
	const kind = KINDS[String(game?.response_kind ?? "")] ?? "toDecimal";
	const tenths = Number(game?.numerator ?? game?.decimal_tenths ?? 0);
	const digits = Array.isArray(game?.decimal_tenths)
		? (game.decimal_tenths as unknown[]).map(Number)
		: [];
	const readings = Array.isArray(game?.reading_tiles)
		? (game.reading_tiles as Record<string, unknown>[]).map((row) => ({
				id: String(row.reading_id),
				label: String(row.label_si),
				digit: readingDigit(String(row.reading_id)),
			}))
		: [];
	return {
		kind,
		tenths:
			Number.isFinite(tenths) && !Array.isArray(game?.decimal_tenths)
				? tenths
				: 0,
		digits,
		readings,
		representation: game?.representation === "circle" ? "circle" : "rectangle",
	};
}

/** 7 → "0.7"; 10 → "1"; 0 → "0". */
export const decimalText = (tenths: number) =>
	tenths >= 10 ? "1" : tenths <= 0 ? "0" : `0.${tenths}`;

/** How many tenths the task's target is (a reading's digit for reading rounds). */
export const targetOf = (task: LightTask, round = 0) =>
	task.kind === "read" ? (task.readings[round]?.digit ?? 0) : task.tenths;

/** A reading matched to the decimal the child chose. */
export type Match = { readingId: string; digit: number };

export function readResponse(
	matches: Match[],
	revisions: number,
): ConstructedResponse {
	return {
		kind: "decimal_reading_match",
		matches: matches.map((row) => ({
			decimal_tenths: row.digit,
			reading_id: row.readingId,
		})),
		interaction_trace: matches.map(
			(row) => `match:${row.digit}:${row.readingId}`,
		),
		revisions,
	} as ConstructedResponse;
}

export function shadeResponse(
	task: LightTask,
	selected: number[],
	trace: string[],
	revisions: number,
): ConstructedResponse {
	const parts = [...new Set(selected)].sort((a, b) => a - b);
	return {
		kind: "decimal_tenths_shading",
		representation: task.representation,
		decimal_tenths: task.tenths,
		selected_part_indices: parts,
		selected_count: parts.length,
		total_parts: 10,
		interaction_trace: trace,
		revisions,
	} as ConstructedResponse;
}

export function toDecimalResponse(
	task: LightTask,
	digit: number,
	trace: string[],
): ConstructedResponse {
	return {
		kind: "tenths_fraction_to_decimal",
		numerator: task.tenths,
		denominator: 10,
		fixed_whole_digit: 0,
		entered_tenths_digit: digit,
		decimal_value: `0.${digit}`,
		input_trace: trace.length ? trace : [`tenths:${digit}`],
	} as ConstructedResponse;
}

export type FractionPart = "numerator" | "denominator";

export function toFractionResponse(
	task: LightTask,
	numerator: number,
	denominator: number,
	order: FractionPart[],
	trace: string[],
): ConstructedResponse {
	const seen = [...new Set(order)];
	return {
		kind: "decimal_to_tenths_fraction",
		decimal_tenths: task.tenths,
		entered_numerator: numerator,
		entered_denominator: denominator,
		fraction_bar_present: true,
		input_order: seen,
		input_trace: trace,
	} as ConstructedResponse;
}

/** The bottom-of-the-fraction chips: the one that is right, and two common slips. */
export const DENOMINATORS = [1, 10, 100] as const;

export type LightPlace = "lantern-wheel" | "firefly-lantern";

/**
 * Counting help (shading a strip, or the smallest numbers) at the firefly lantern; the decimal and
 * fraction words at the lantern wheel.
 */
export function lightTrainingPlace(task: LightTask): LightPlace {
	if (task.kind === "shade")
		return task.representation === "circle"
			? "lantern-wheel"
			: "firefly-lantern";
	const small =
		task.kind === "read"
			? task.readings.length <= 2
			: task.tenths > 0 && task.tenths <= 2;
	return small ? "firefly-lantern" : "lantern-wheel";
}
