/**
 * Rules for Nimo's Sandcastle (Shapes and solids), free of React. The server scores every answer;
 * these only read the task and turn what the child did into the answer it expects.
 */

import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";

export const SAND_AREA_ID = "G5-AREA-MAT-13";
export const TABLE_SKILL_ID = "G5-MAT-SHAPE-TABLE-01";
export const ORIENTATION_SKILL_ID = "G5-MAT-ORIENTATION-01";
export const NET_SKILL_ID = "G5-MAT-SOLID-NET-01";

/** The castle's three kinds: missing pieces (nets), straight and level, and Kiki's shape sign. */
export const MISSION_SKILLS = [
	NET_SKILL_ID,
	ORIENTATION_SKILL_ID,
	TABLE_SKILL_ID,
] as const;

/** A random castle kind first (never the last one's), then the rest as fallbacks. */
export function missionOrder(
	previous: string | null,
	random: () => number = Math.random,
): string[] {
	const choices = MISSION_SKILLS.filter((skill) => skill !== previous);
	const first = choices[Math.floor(random() * choices.length)] ?? NET_SKILL_ID;
	const rest = MISSION_SKILLS.filter(
		(skill) => skill !== first && skill !== previous,
	);
	return [
		first,
		...rest,
		...(previous && previous !== first ? [previous] : []),
	];
}

export type SolidId = "cube" | "cuboid" | "cylinder" | "triangular_pyramid";
export type Field = "faces" | "vertices" | "edges";
export const FIELDS: readonly Field[] = ["faces", "vertices", "edges"];

export const SOLID_NAMES: Record<SolidId, string> = {
	cube: "ඝනකය",
	cuboid: "ඝනකාභය",
	cylinder: "සිලින්ඩරය",
	triangular_pyramid: "චතුස්තලය",
};

export const FIELD_NAMES: Record<Field, string> = {
	faces: "මුහුණත්",
	vertices: "ශීර්ෂ (කොන්)",
	edges: "දාර",
};

/** What each part of the castle is made of. */
export const CASTLE_PARTS: Record<SolidId, string> = {
	cube: "කොටු ගල",
	cuboid: "පාලම",
	cylinder: "රවුම් කුලුන",
	triangular_pyramid: "උල් වහල",
};

export type Orientation = "horizontal" | "vertical";
export const ORIENTATION_NAMES: Record<Orientation, string> = {
	horizontal: "↔ තිරස්",
	vertical: "↕ සිරස්",
};

/** What each orientation example shows at the castle. */
export const EXAMPLE_NAMES: Record<string, string> = {
	spirit_level: "මට්ටම් කෝදුව",
	shelf: "වැලි තට්ටුව",
	plumb_line: "ලඹ නූල",
	wall_edge: "බිත්තියේ දාරය",
};

export type SandTask = {
	kind: "table" | "orientation" | "nets";
	/** The table's rows, in order. */
	rows: SolidId[];
	/** The orientation examples, in order. */
	examples: string[];
	/** The castle's gaps (solids) and the paper nets on the tray, in their orders. */
	solids: SolidId[];
	nets: SolidId[];
};

const solidList = (value: unknown): SolidId[] =>
	Array.isArray(value)
		? (value.filter((item) => typeof item === "string") as SolidId[])
		: [];

export function readTask(game: Record<string, unknown> | undefined): SandTask {
	const responseKind = game?.response_kind;
	return {
		kind:
			responseKind === "shape_property_table"
				? "table"
				: responseKind === "orientation_identification"
					? "orientation"
					: "nets",
		rows: solidList(game?.row_ids),
		examples: Array.isArray(game?.example_ids)
			? game.example_ids.map(String)
			: [],
		solids: solidList(game?.solid_ids),
		nets: solidList(game?.net_ids),
	};
}

export type Counts = Partial<Record<Field, number>>;

/**
 * The scored answer of Kiki's shape sign: every row's three counts, and the cells the child
 * filled (in the table's order). A cell left empty counts as 0 and is not listed as filled.
 */
export function tableResponse(
	task: SandTask,
	counts: Partial<Record<SolidId, Counts>>,
): ConstructedResponse {
	return {
		kind: "shape_property_table",
		rows: task.rows.map((solid) => ({
			solid_id: solid,
			faces: counts[solid]?.faces ?? 0,
			vertices: counts[solid]?.vertices ?? 0,
			edges: counts[solid]?.edges ?? 0,
		})),
		filled_cells: task.rows.flatMap((solid) =>
			FIELDS.filter((field) => counts[solid]?.[field] !== undefined).map(
				(field) => `${solid}:${field}`,
			),
		),
	};
}

/** The scored answer of straight and level: each example and what the child called it. */
export function orientationResponse(
	task: SandTask,
	chosen: Record<string, Orientation>,
): ConstructedResponse {
	return {
		kind: "orientation_identification",
		selections: task.examples.map((example) => ({
			example_id: example,
			orientation: chosen[example] ?? "horizontal",
		})),
	};
}

/** The scored answer of matching nets: the net put in each gap, and the order they went in. */
export function netResponse(
	task: SandTask,
	placed: Partial<Record<SolidId, SolidId>>,
	order: readonly SolidId[],
): ConstructedResponse {
	return {
		kind: "solid_net_match",
		matches: task.solids.map((solid) => ({
			solid_id: solid,
			net_id: placed[solid] ?? "",
		})),
		interaction_trace: order.map(
			(solid) => `match:${solid}:${placed[solid] ?? ""}`,
		),
	};
}

/** Where a help round is played: nets at the paper-folding table, the rest at the sand moulds. */
export type SandPlace = "paper-folding" | "sand-moulds";

export function sandTrainingPlace(task: SandTask): SandPlace {
	return task.kind === "nets" ? "paper-folding" : "sand-moulds";
}
