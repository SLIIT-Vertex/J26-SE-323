/**
 * Rules for Nimo's Toy Railway (Roman numerals 1–20), free of React. The server scores every
 * answer; these only read the task and turn the child's tracks, tiles and signs into the answer it
 * expects. Roman numerals are only ever the canonical forms (IV, never IIII).
 */

import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";

export const ROMAN_AREA_ID = "G5-AREA-MAT-16";
export const MATCH_SKILL_ID = "G5-MAT-ROMAN-MATCH-01";
export const COUNT_SKILL_ID = "G5-MAT-ROMAN-COUNT-01";
export const SUM_SKILL_ID = "G5-MAT-ROMAN-ARITHMETIC-01";

/** The journey is always the railway; sums and counting are fallbacks when it runs out. */
export const missionOrder = (): string[] => [
	MATCH_SKILL_ID,
	SUM_SKILL_ID,
	COUNT_SKILL_ID,
];

const ROMANS = [
	"",
	"i",
	"ii",
	"iii",
	"iv",
	"v",
	"vi",
	"vii",
	"viii",
	"ix",
	"x",
	"xi",
	"xii",
	"xiii",
	"xiv",
	"xv",
	"xvi",
	"xvii",
	"xviii",
	"xix",
	"xx",
] as const;

/** 14 → "xiv" (lower case, the server's form); "" outside 1–20. */
export const toRoman = (value: number) => ROMANS[value] ?? "";

/** "xiv" → 14; null for anything that is not a canonical numeral 1–20. */
export function fromRoman(text: string): number | null {
	const at = ROMANS.indexOf(text.toLowerCase() as (typeof ROMANS)[number]);
	return at > 0 ? at : null;
}

/** How a numeral is shown: capitals, as in the textbook. */
export const shown = (roman: string) => roman.toUpperCase();

export type RomanSymbol = "i" | "v" | "x";
export const SYMBOLS: readonly RomanSymbol[] = ["i", "v", "x"];

export type TrainKind = "match" | "count" | "sum";

export type TrainTask = {
	kind: TrainKind;
	/** Matching: the numbers to reach, in the server's order, and its numeral tiles. */
	values: number[];
	tiles: string[];
	roundId: string;
	/** Counting: the passengers. */
	groupId: string;
	emojiId: string;
	emoji: string;
	quantity: number;
	/** Sums: left (+ or −) right. */
	problemId: string;
	left: string;
	right: string;
	operation: "add" | "subtract";
};

const KINDS: Record<string, TrainKind> = {
	roman_numeral_match: "match",
	emoji_quantity_to_roman: "count",
	roman_arithmetic: "sum",
};

export function readTask(game: Record<string, unknown> | undefined): TrainTask {
	const list = (key: string) =>
		Array.isArray(game?.[key]) ? (game[key] as unknown[]) : [];
	return {
		kind: KINDS[String(game?.response_kind ?? "")] ?? "match",
		values: list("arabic_values").map(Number),
		tiles: list("roman_tiles").map(String),
		roundId: String(game?.round_id ?? ""),
		groupId: String(game?.group_id ?? ""),
		emojiId: String(game?.emoji_id ?? ""),
		emoji: String(game?.emoji_symbol ?? "🐰"),
		quantity: Number(game?.quantity ?? 0),
		problemId: String(game?.problem_id ?? ""),
		left: String(game?.left_roman ?? ""),
		right: String(game?.right_roman ?? ""),
		operation: game?.operation === "subtract" ? "subtract" : "add",
	};
}

/** A fixed shuffle so the right choice is not always in the same place. */
function arrange<T>(items: T[], seed: number): T[] {
	const out = [...items];
	let state = (seed * 2654435761) >>> 0;
	for (let at = out.length - 1; at > 0; at--) {
		state = (state * 1103515245 + 12345) >>> 0;
		const pick = state % (at + 1);
		[out[at], out[pick]] = [out[pick] as T, out[at] as T];
	}
	return out;
}

/** The three tracks at a journey stop: the right station and two other signs from the round. */
export function stopChoices(task: TrainTask, stop: number): string[] {
	const value = task.values[stop] ?? 1;
	const right = toRoman(value);
	const others = task.tiles.filter((tile) => tile !== right);
	const rotated = [
		...others.slice(stop % Math.max(others.length, 1)),
		...others,
	];
	const picked = [...new Set(rotated)].slice(0, 2);
	for (const extra of [value + 1, value - 1, value + 2])
		if (picked.length < 2 && toRoman(extra) && !picked.includes(toRoman(extra)))
			picked.push(toRoman(extra));
	return arrange([right, ...picked], value + stop * 7);
}

/** The three signs for a passenger count: the right one and two common slips (never IIII). */
export function signChoices(quantity: number): string[] {
	const right = toRoman(quantity);
	const flip: Record<string, string> = {
		iv: "vi",
		vi: "iv",
		ix: "xi",
		xi: "ix",
	};
	const near = flip[right] || toRoman(quantity + 1) || toRoman(quantity - 1);
	const other =
		[quantity - 1, quantity + 2, quantity + 1]
			.map(toRoman)
			.find((roman) => roman && roman !== right && roman !== near) ?? "";
	return arrange([right, near, other].filter(Boolean), quantity);
}

export function matchResponse(
	task: TrainTask,
	chosen: string[],
	revisions: number,
): ConstructedResponse {
	const matches = task.values.map((value, at) => ({
		arabic_value: value,
		selected_roman: chosen[at] ?? "",
	}));
	return {
		kind: "roman_numeral_match",
		round_id: task.roundId,
		matches,
		interaction_trace: matches.map(
			(row) => `match:${row.arabic_value}:${row.selected_roman}`,
		),
		revisions,
	} as ConstructedResponse;
}

export function countResponse(
	task: TrainTask,
	counted: number[],
	roman: string,
	revisions: number,
): ConstructedResponse {
	return {
		kind: "emoji_quantity_to_roman",
		group_id: task.groupId,
		emoji_id: task.emojiId,
		quantity: counted.length,
		counted_indices: counted,
		constructed_symbols: [...roman] as RomanSymbol[],
		final_roman: roman,
		interaction_trace: [
			...counted.map((index) => `count:${index}`),
			...[...roman].map((symbol) => `symbol:${symbol}`),
		],
		revisions,
	} as ConstructedResponse;
}

export function sumResponse(
	task: TrainTask,
	leftWork: number | null,
	rightWork: number | null,
	built: string,
	revisions: number,
): ConstructedResponse {
	const fromWork =
		leftWork !== null && rightWork !== null
			? task.operation === "add"
				? leftWork + rightWork
				: leftWork - rightWork
			: 0;
	return {
		kind: "roman_arithmetic",
		problem_id: task.problemId,
		left_roman: task.left,
		operation: task.operation,
		right_roman: task.right,
		left_value_work: leftWork,
		right_value_work: rightWork,
		constructed_result_symbols: [...built] as RomanSymbol[],
		final_roman: built,
		final_value: fromRoman(built) ?? fromWork,
		interaction_trace: [
			`left:${leftWork ?? ""}`,
			`right:${rightWork ?? ""}`,
			...[...built].map((symbol) => `symbol:${symbol}`),
		],
		revisions,
	} as ConstructedResponse;
}

export type TrainPlace = "sign-machine" | "passenger-train";

/** Counting at the passenger train; numbers and sums at the sign machine. */
export const trainTrainingPlace = (task: TrainTask): TrainPlace =>
	task.kind === "count" ? "passenger-train" : "sign-machine";
