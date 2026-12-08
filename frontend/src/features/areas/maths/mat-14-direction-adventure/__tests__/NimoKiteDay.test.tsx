import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlagRun } from "../FlagRun";
import {
	type Direction,
	DIRECTIONS,
	directionOfDrag,
	EMPTY_ANSWER,
	giveFlag,
	kiteResponse,
	kiteTrainingPlace,
	readTask,
	SCENE_SKILL_ID,
	SECONDARY_SKILL_ID,
	takeFlag,
} from "../kiteRules";
import { NimoKiteDay } from "../NimoKiteDay";
import { WindWheel } from "../WindWheel";

vi.mock("../../../../mobile-learning-flow/landscape/orientation", () => ({
	lockOrientation: vi.fn(async () => true),
}));

const evidence = { reset: vi.fn(), note: vi.fn(), summary: vi.fn() };
const ARROW: Record<Direction, string> = {
	north: "↑",
	north_east: "↗",
	east: "→",
	south_east: "↘",
	south: "↓",
	south_west: "↙",
	west: "←",
	north_west: "↖",
};
const PLACES = [
	"dagoba",
	"mango_tree",
	"house",
	"school",
	"shop",
	"gate",
	"coconut_tree",
	"post_office",
];
const SCENE_GAME = {
	schema_version: "direction-adventure-item-v1",
	chapter: "kite_flying",
	response_kind: "place_direction_scene",
	scene_id: "scene-abc",
	placements: PLACES.map((place_id, at) => ({
		place_id,
		direction: DIRECTIONS[at],
		label_si: place_id,
	})),
	statements: PLACES.map((place_id, at) => ({
		statement_id: `statement-${at + 1}`,
		place_id,
		template_si: "",
	})),
	direction_options: DIRECTIONS,
};
const SECONDARY_GAME = {
	schema_version: "direction-adventure-item-v1",
	chapter: "wind_wheel",
	response_kind: "secondary_direction_compass",
	active_positions: ["top_right", "bottom_left"],
	anchor_directions: ["north", "east", "south", "west"],
	direction_options: ["north_east", "south_east", "south_west", "north_west"],
};
const MAIN_GAME = {
	schema_version: "direction-adventure-item-v1",
	chapter: "flag_run",
	response_kind: "main_direction_compass",
	active_positions: ["top", "left"],
	direction_options: ["north", "east", "south", "west"],
};

const ROUND = {
	presentation_id: "00000000-0000-4000-8000-0000000000b1",
	revision_id: "G5-MAT-DIRECTION-SCENE-01:unsupported_before:1@v1",
	measurement_role: "unsupported_before",
	assistance_state: "none",
	prompt_si: "සරුංගලය යවමු!",
	accessibility_label_si: "",
	options: [],
	content_version: "v1",
	game: SCENE_GAME,
};
const AFTER = {
	...ROUND,
	presentation_id: "00000000-0000-4000-8000-0000000000a1",
	revision_id: "G5-MAT-DIRECTION-SCENE-01:unsupported_after:1@v1",
	measurement_role: "unsupported_after",
};
const WHEEL_ROUND = {
	scaffold_id: "s1",
	revision_id: "support-1",
	scaffold_type: "step_by_step_guidance",
	title_si: "",
	body_si: [],
	visual_alt_text_si: null,
	maximum_steps: 3,
	game_manifest: {
		schema_version: "support-round-v1",
		activity_id: "a1",
		revision_id: "support-manifest-1",
		deterministic_seed: 1,
		skill_id: SECONDARY_SKILL_ID,
		scaffold_type: "step_by_step_guidance",
		english_tag_key: "STEP_BY_STEP_GUIDANCE",
		renderer_id: "direction",
		parallel_example_id: "p1",
		parallel_example_version: "v1",
		parallel_values: [],
		required_actions: 1,
		round_number: 1,
		stage_index: 0,
		stage_count: 1,
		stage_kind: "target",
		cues_si: [],
		lesson: null,
		activity: {
			presentation_id: "00000000-0000-4000-8000-0000000000c1",
			revision_id: "wheel-1",
			skill_id: SECONDARY_SKILL_ID,
			prompt_si: "wheel",
			game: SECONDARY_GAME,
			returns_to_failed_item: true,
		},
		worked_example: null,
	},
};

function byLabel(host: HTMLElement, label: string) {
	const element = host.querySelector<HTMLButtonElement>(
		`[aria-label="${label}"]`,
	);
	if (!element) throw new Error(`missing ${label}`);
	return element;
}

const byStart = (host: HTMLElement, text: string) => {
	const element = [...host.querySelectorAll("button")].find((button) =>
		button.textContent?.trim().startsWith(text),
	);
	if (!element) throw new Error(`missing ${text}`);
	return element;
};

async function tap(element: Element, times = 1) {
	for (let step = 0; step < times; step++)
		await act(async () => (element as HTMLElement).click());
}

describe("kite day rules", () => {
	it("asks for every place's direction once, never in plain clockwise order", () => {
		const task = readTask(SCENE_GAME);
		expect(task.spots).toHaveLength(8);
		expect([...task.asks].sort()).toEqual([...DIRECTIONS].sort());
		expect(task.asks).not.toEqual(DIRECTIONS);
		expect(readTask(SCENE_GAME).asks).toEqual(task.asks);
	});

	it("turns the flags into the scene answer the server expects", () => {
		const task = readTask(SCENE_GAME);
		let answer = EMPTY_ANSWER;
		for (const spot of task.spots) answer = giveFlag(answer, spot, spot.at);
		const shop = task.spots.find((spot) => spot.id === "shop");
		if (!shop) throw new Error("no shop");
		answer = giveFlag(takeFlag(answer, shop), shop, "south");
		const response = kiteResponse(task, answer) as unknown as {
			selections: unknown[];
			selection_order: string[];
			revisions: number;
		};
		expect(response).toMatchObject({
			kind: "place_direction_scene",
			scene_id: "scene-abc",
			revisions: 1,
		});
		expect(response.selections[0]).toEqual({
			statement_id: "statement-1",
			place_id: "dagoba",
			selected_direction: "north",
		});
		expect(response.selection_order.at(-1)).toBe("statement-5");
		expect(new Set(response.selection_order).size).toBe(8);
	});

	it("snaps a drag to the nearest direction, north up", () => {
		expect(directionOfDrag(0, -100)).toBe("north");
		expect(directionOfDrag(80, -90)).toBe("north_east");
		expect(directionOfDrag(-100, 10)).toBe("west");
		expect(directionOfDrag(80, 90, true)).toBe("south");
		expect(directionOfDrag(3, 4)).toBeNull();
	});

	it("sends diagonals to the wind wheel and main directions to the flag run", () => {
		expect(kiteTrainingPlace(readTask(SECONDARY_GAME))).toBe("wind-wheel");
		expect(kiteTrainingPlace(readTask(MAIN_GAME))).toBe("flag-run");
		const simpler = {
			...SCENE_GAME,
			statements: SCENE_GAME.statements.filter((_, at) => at % 2 === 0),
		};
		expect(kiteTrainingPlace(readTask(simpler))).toBe("flag-run");
		expect(kiteTrainingPlace(readTask(SCENE_GAME))).toBe("wind-wheel");
	});
});

describe("Nimo's Kite Day", () => {
	let host: HTMLDivElement;
	let root: Root;

	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		host = document.createElement("div");
		document.body.append(host);
		root = createRoot(host);
	});

	afterEach(async () => {
		await act(async () => root.unmount());
		host.remove();
		vi.useRealTimers();
		vi.restoreAllMocks();
		vi.clearAllMocks();
	});

	it("flies the kite to every place, then turns the wind wheel after a muddle", async () => {
		const api = {
			open: vi.fn(async () => ({
				episode_id: "e1",
				status: "active",
				manifest: ROUND,
			})),
			answerBefore: vi.fn(async () => ({
				episode_id: "e1",
				status: "support_active",
				support: WHEEL_ROUND,
				server_score: {
					correct: false,
					presentation_id: ROUND.presentation_id,
					item_revision_id: ROUND.revision_id,
				},
			})),
			answerSupported: vi.fn(async () => ({
				episode_id: "e1",
				status: "support_active",
				support_round: {
					withdrawal_allowed: true,
					support_revision_id: "support-1",
					manifest_revision_id: "support-manifest-1",
				},
			})),
			completeSupport: vi.fn(),
			withdrawSupport: vi.fn(async () => ({
				episode_id: "e1",
				status: "withdrawn",
			})),
			presentAfter: vi.fn(async () => ({
				episode_id: "e1",
				status: "active",
				manifest: AFTER,
			})),
			answerAfter: vi.fn(),
		};
		await act(async () => {
			root.render(
				<NimoKiteDay
					api={api as never}
					learnerId="00000000-0000-4000-8000-000000000001"
					condition="proposed"
					reducedMotion
					onBack={() => undefined}
					onFailure={() => undefined}
				/>,
			);
		});
		await tap(byStart(host, "සරුංගලය යවමු!"));
		expect(api.open).toHaveBeenCalledWith(
			expect.objectContaining({
				area_id: "G5-AREA-MAT-14",
				atomic_skill_id: SCENE_SKILL_ID,
			}),
			expect.any(String),
		);
		const asks = readTask(SCENE_GAME).asks;
		// A muddle: north-east and north-west swapped.
		const swap: Partial<Record<Direction, Direction>> = {
			north_east: "north_west",
			north_west: "north_east",
		};
		expect(host.querySelector(".kite-send")).toBeNull();
		for (const ask of asks) {
			expect(host.querySelector(".kite-bubble")?.textContent).toContain(
				"සරුංගලය යවමු",
			);
			await tap(byLabel(host, ARROW[swap[ask] ?? ask]));
		}
		// The same place twice only nudges.
		await tap(byLabel(host, "↑"));
		expect(host.querySelectorAll(".planted-flag")).toHaveLength(8);
		await tap(byStart(host, "🪁"));
		const [, body] = api.answerBefore.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(body.constructed_response).toMatchObject({
			kind: "place_direction_scene",
			scene_id: "scene-abc",
			revisions: 0,
		});
		const selections = (
			body.constructed_response as {
				selections: { place_id: string; selected_direction: string }[];
			}
		).selections;
		expect(selections.find((row) => row.place_id === "mango_tree")).toEqual(
			expect.objectContaining({ selected_direction: "north_west" }),
		);
		expect(Object.keys(body.interaction_summary as object).sort()).toEqual([
			"active_time_ms",
			"attempt_count",
			"correction_count",
			"first_action_ms",
			"move_count",
		]);

		await act(async () => vi.advanceTimersByTime(2000));
		await tap(byStart(host, "යමු!"));
		expect(
			host.querySelector("[data-training-place='wind-wheel']"),
		).not.toBeNull();
		const wheelAsks = readTask(SECONDARY_GAME).asks;
		let turn = 0;
		for (const ask of wheelAsks) {
			const target = DIRECTIONS.indexOf(ask);
			while (turn < target) {
				await tap(byLabel(host, "දකුණතට කරකවමු"));
				turn += 1;
			}
			while (turn > target) {
				await tap(byLabel(host, "වමට කරකවමු"));
				turn -= 1;
			}
			await tap(byStart(host, "💨"));
		}
		expect(host.querySelector(".wind-wheel-game[data-done]")).not.toBeNull();
		await tap(byStart(host, "බලමු!"));
		expect(api.answerSupported).toHaveBeenCalledWith(
			"e1",
			expect.objectContaining({
				constructed_response: expect.objectContaining({
					kind: "secondary_direction_compass",
					anchor_directions_seen: ["north", "east", "south", "west"],
					selections: [
						{ position: "top_right", direction: "north_east" },
						{ position: "bottom_left", direction: "south_west" },
					],
				}),
			}),
			expect.any(String),
		);
		await tap(byStart(host, "සරුංගලය ගමු"));
		expect(api.withdrawSupport).toHaveBeenCalled();
		expect(host.querySelector(".kite-bubble")?.textContent).toContain(
			"අලුත් සරුංගල් වටයක්",
		);
	});
});

describe("the help games", () => {
	let host: HTMLDivElement;
	let root: Root;

	beforeEach(() => {
		host = document.createElement("div");
		document.body.append(host);
		root = createRoot(host);
	});

	afterEach(async () => {
		await act(async () => root.unmount());
		host.remove();
		vi.clearAllMocks();
	});

	it("runs Nimo to the flags and only counts a flag that is there", async () => {
		const onResponse = vi.fn();
		const task = readTask(MAIN_GAME);
		await act(async () =>
			root.render(
				<FlagRun task={task} evidence={evidence} onResponse={onResponse} />,
			),
		);
		// Nothing stands to the east: a nudge, no flag.
		await tap(byLabel(host, "→"));
		expect(host.querySelector(".kite-bubble")?.textContent).toContain(
			"කොඩියක් නෑ",
		);
		for (const ask of task.asks) await tap(byLabel(host, ARROW[ask]));
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "main_direction_compass",
			selections: [
				{ position: "top", direction: "north" },
				{ position: "left", direction: "west" },
			],
			selection_order: task.asks.map((ask) =>
				ask === "north" ? "top" : "left",
			),
		});
	});

	it("tells the child when the wheel points at a main direction", async () => {
		const onResponse = vi.fn();
		const task = readTask(SECONDARY_GAME);
		await act(async () =>
			root.render(
				<WindWheel
					task={task}
					hint
					evidence={evidence}
					onResponse={onResponse}
				/>,
			),
		);
		await tap(byStart(host, "💨"));
		expect(host.querySelector(".nimo-says-bubble")?.textContent).toContain(
			"ඒ උතුර",
		);
		expect(host.querySelector(".wheel-word[data-ghost]")).not.toBeNull();
		expect(onResponse).toHaveBeenLastCalledWith(null);
	});
});
