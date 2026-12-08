/**
 * Rules for Nimo's Kite Day (directions), free of React. The server scores every answer; these
 * only read the task and turn where the child sent the kite (or ran) into the answer it expects.
 *
 * Every task becomes the same thing: spots around a middle point, each at one of the eight
 * directions (a place in the playground, or a flag), and a list of directions Nimo asks for. When
 * the child sends the kite one way for an asked direction, the spot there gets that direction's
 * flag; the answer is which direction each spot got.
 */

import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";

export const KITE_AREA_ID = "G5-AREA-MAT-14";
export const MAIN_SKILL_ID = "G5-MAT-DIRECTION-MAIN-01";
export const SECONDARY_SKILL_ID = "G5-MAT-DIRECTION-SECONDARY-01";
export const SCENE_SKILL_ID = "G5-MAT-DIRECTION-SCENE-01";

/** The kite field is the playground with its places; the others are fallbacks when it runs out. */
export const MISSION_SKILLS = [
	SCENE_SKILL_ID,
	SECONDARY_SKILL_ID,
	MAIN_SKILL_ID,
] as const;

export type Direction =
	| "north"
	| "north_east"
	| "east"
	| "south_east"
	| "south"
	| "south_west"
	| "west"
	| "north_west";

/** Clockwise from north (north is always at the top of the screen). */
export const DIRECTIONS: readonly Direction[] = [
	"north",
	"north_east",
	"east",
	"south_east",
	"south",
	"south_west",
	"west",
	"north_west",
];

export const MAIN_DIRECTIONS: readonly Direction[] = [
	"north",
	"east",
	"south",
	"west",
];

export const DIRECTION_NAMES: Record<Direction, string> = {
	north: "උතුර",
	north_east: "ඊසාන",
	east: "නැගෙනහිර",
	south_east: "ගිනිකොණ",
	south: "දකුණ",
	south_west: "නිරිත",
	west: "බස්නාහිර",
	north_west: "වයඹ",
};

/** "Towards …": උතුරට, ඊසානට … */
export const DIRECTION_TO: Record<Direction, string> = {
	north: "උතුරට",
	north_east: "ඊසානට",
	east: "නැගෙනහිරට",
	south_east: "ගිනිකොණට",
	south: "දකුණට",
	south_west: "නිරිතට",
	west: "බස්නාහිරට",
	north_west: "වයඹට",
};

/** One step on the screen for each direction (x right, y down). */
export const STEP: Record<Direction, readonly [number, number]> = {
	north: [0, -1],
	north_east: [1, -1],
	east: [1, 0],
	south_east: [1, 1],
	south: [0, 1],
	south_west: [-1, 1],
	west: [-1, 0],
	north_west: [-1, -1],
};

/** The server's compass positions and the direction each one is. */
export const POSITION_DIRECTION: Record<string, Direction> = {
	top: "north",
	top_right: "north_east",
	right: "east",
	bottom_right: "south_east",
	bottom: "south",
	bottom_left: "south_west",
	left: "west",
	top_left: "north_west",
};

export const PLACE_NAMES: Record<string, string> = {
	dagoba: "චෛත්‍යය",
	mango_tree: "අඹ ගස",
	house: "නිවස",
	school: "පාසල",
	shop: "කඩේ",
	gate: "ගේට්ටුව",
	coconut_tree: "පොල් ගස",
	post_office: "තැපැල් කන්තෝරුව",
};

export type KiteKind = "main" | "secondary" | "scene";

/** A spot around the middle: a place (scene) or a flag stand (compass), at one direction. */
export type Spot = {
	/** The server's position (compass) or place id (scene). */
	id: string;
	at: Direction;
	place?: string;
	/** Whether a flag can go here (the server asks about it). */
	asked: boolean;
};

export type KiteTask = {
	kind: KiteKind;
	spots: Spot[];
	/** The directions Nimo asks for, one at a time. */
	asks: Direction[];
	/** The four main directions shown (the diagonal skill expects them seen). */
	anchors: string[];
	sceneId: string;
	statements: { statement_id: string; place_id: string }[];
};

const KINDS: Record<string, KiteKind> = {
	main_direction_compass: "main",
	secondary_direction_compass: "secondary",
	place_direction_scene: "scene",
};

const isDirection = (value: unknown): value is Direction =>
	typeof value === "string" && (DIRECTIONS as string[]).includes(value);

/** A fixed shuffle (the same task always asks in the same order), never plain clockwise. */
export function shuffleAsks(asks: Direction[], seed: string): Direction[] {
	let state = 0;
	for (const char of seed) state = (state * 31 + char.charCodeAt(0)) >>> 0;
	const next = () => {
		state = (state * 1103515245 + 12345) >>> 0;
		return state / 2 ** 32;
	};
	const out = [...asks];
	for (let at = out.length - 1; at > 0; at--) {
		const pick = Math.floor(next() * (at + 1));
		[out[at], out[pick]] = [out[pick] as Direction, out[at] as Direction];
	}
	// A clockwise (or anticlockwise) run would give the next answer away: turn it.
	const clockwise = out.every(
		(direction, at) =>
			at === 0 ||
			Math.abs(
				DIRECTIONS.indexOf(direction) -
					DIRECTIONS.indexOf(out[at - 1] as Direction),
			) === 1,
	);
	if (clockwise && out.length > 2)
		[out[0], out[1]] = [out[1] as Direction, out[0] as Direction];
	return out;
}

export function readTask(game: Record<string, unknown> | undefined): KiteTask {
	const kind = KINDS[String(game?.response_kind ?? "")] ?? "scene";
	if (kind === "scene") {
		const placements = Array.isArray(game?.placements)
			? (game.placements as Record<string, unknown>[])
			: [];
		const statements = Array.isArray(game?.statements)
			? (game.statements as Record<string, unknown>[]).map((row) => ({
					statement_id: String(row.statement_id),
					place_id: String(row.place_id),
				}))
			: [];
		const asked = new Set(statements.map((row) => row.place_id));
		const spots = placements
			.filter((row) => isDirection(row.direction))
			.map((row) => ({
				id: String(row.place_id),
				at: row.direction as Direction,
				place: String(row.place_id),
				asked: asked.has(String(row.place_id)),
			}));
		const sceneId = String(game?.scene_id ?? "");
		return {
			kind,
			spots,
			asks: shuffleAsks(
				spots.filter((spot) => spot.asked).map((spot) => spot.at),
				sceneId,
			),
			anchors: [],
			sceneId,
			statements,
		};
	}
	const positions = Array.isArray(game?.active_positions)
		? (game.active_positions as unknown[]).map(String)
		: [];
	const spots = positions
		.filter((position) => POSITION_DIRECTION[position])
		.map((position) => ({
			id: position,
			at: POSITION_DIRECTION[position] as Direction,
			asked: true,
		}));
	return {
		kind,
		spots,
		asks: shuffleAsks(
			spots.map((spot) => spot.at),
			positions.join(","),
		),
		anchors: Array.isArray(game?.anchor_directions)
			? (game.anchor_directions as unknown[]).map(String)
			: [],
		sceneId: "",
		statements: [],
	};
}

/** The spot sitting at a direction, if any. */
export const spotAt = (task: KiteTask, direction: Direction) =>
	task.spots.find((spot) => spot.at === direction);

/** What the child did: the direction each spot got, in the order the flags went in. */
export type KiteAnswer = {
	given: Record<string, Direction>;
	order: string[];
	revisions: number;
};

export const EMPTY_ANSWER: KiteAnswer = { given: {}, order: [], revisions: 0 };

/** The asks still waiting for a flag. */
export const openAsks = (task: KiteTask, answer: KiteAnswer) => {
	const used = new Set(Object.values(answer.given));
	return task.asks.filter((direction) => !used.has(direction));
};

/** Send the current ask's flag to the spot at `towards`. */
export function giveFlag(
	answer: KiteAnswer,
	spot: Spot,
	direction: Direction,
): KiteAnswer {
	return {
		...answer,
		given: { ...answer.given, [spot.id]: direction },
		order: [...answer.order.filter((id) => id !== spot.id), spot.id],
	};
}

/** Take a spot's flag back (that direction is asked again). */
export function takeFlag(answer: KiteAnswer, spot: Spot): KiteAnswer {
	const given = { ...answer.given };
	delete given[spot.id];
	return {
		given,
		order: answer.order.filter((id) => id !== spot.id),
		revisions: answer.revisions + 1,
	};
}

/** The answer the server expects (every asked spot has a flag). */
export function kiteResponse(
	task: KiteTask,
	answer: KiteAnswer,
): ConstructedResponse {
	if (task.kind === "scene") {
		const byPlace = new Map(
			task.statements.map((row) => [row.place_id, row.statement_id]),
		);
		return {
			kind: "place_direction_scene",
			scene_id: task.sceneId,
			selections: task.statements.map((row) => ({
				statement_id: row.statement_id,
				place_id: row.place_id,
				selected_direction: answer.given[row.place_id] ?? "north",
			})),
			selection_order: answer.order
				.map((id) => byPlace.get(id))
				.filter((id): id is string => Boolean(id)),
			revisions: answer.revisions,
		} as ConstructedResponse;
	}
	const selections = task.spots.map((spot) => ({
		position: spot.id,
		direction: answer.given[spot.id] ?? spot.at,
	}));
	const selection_order = answer.order.filter((id) =>
		task.spots.some((spot) => spot.id === id),
	);
	return (
		task.kind === "main"
			? { kind: "main_direction_compass", selections, selection_order }
			: {
					kind: "secondary_direction_compass",
					anchor_directions_seen: task.anchors,
					selections,
					selection_order,
				}
	) as ConstructedResponse;
}

/** Whether every asked spot has a flag. */
export const allFlagsOut = (task: KiteTask, answer: KiteAnswer) =>
	task.spots.every((spot) => !spot.asked || answer.given[spot.id]);

export type KitePlace = "wind-wheel" | "flag-run";

/** Four main directions: run to the flags; anything diagonal: the wind wheel. */
export function kiteTrainingPlace(task: KiteTask): KitePlace {
	return task.asks.every((direction) => MAIN_DIRECTIONS.includes(direction))
		? "flag-run"
		: "wind-wheel";
}

/** The direction nearest to a drag (screen x right, y down); `four` snaps to the main ones. */
export function directionOfDrag(
	dx: number,
	dy: number,
	four = false,
): Direction | null {
	if (Math.hypot(dx, dy) < 24) return null;
	const turn = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 = north, clockwise
	const parts = four ? 4 : 8;
	const index =
		(Math.round((((turn + 360) % 360) / 360) * parts) + parts) % parts;
	return four
		? (MAIN_DIRECTIONS[index] as Direction)
		: (DIRECTIONS[index] as Direction);
}

/** The order of kite-field kinds: always the playground first; fallbacks after. */
export const missionOrder = (): string[] => [...MISSION_SKILLS];
