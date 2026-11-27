import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { foldSteps, NETS } from "../geometry";
import { NimoSandcastle } from "../NimoSandcastle";
import { SandMoulds } from "../SandMoulds";
import {
	missionOrder,
	NET_SKILL_ID,
	readTask,
	tableResponse,
} from "../shapeRules";

vi.mock("../../../../mobile-learning-flow/landscape/orientation", () => ({
	lockOrientation: vi.fn(async () => true),
}));

const evidence = { reset: vi.fn(), note: vi.fn(), summary: vi.fn() };
const ALL = ["cube", "cuboid", "cylinder", "triangular_pyramid"];
const NET_ORDER = ["cuboid", "cube", "triangular_pyramid", "cylinder"];

const CASTLE = {
	presentation_id: "00000000-0000-4000-8000-0000000000b1",
	revision_id: "G5-MAT-SOLID-NET-01:unsupported_before:1@v1",
	measurement_role: "unsupported_before",
	assistance_state: "none",
	prompt_si: "මේ හිස් තැන්වලට හරි හැඩය දාමු!",
	accessibility_label_si: "",
	options: [],
	content_version: "v1",
	game: {
		schema_version: "shape-adventure-item-v1",
		chapter: "paper_folding",
		response_kind: "solid_net_match",
		solid_ids: ALL,
		net_ids: NET_ORDER,
	},
};
const AFTER = {
	...CASTLE,
	presentation_id: "00000000-0000-4000-8000-0000000000a1",
	revision_id: "G5-MAT-SOLID-NET-01:unsupported_after:1@v1",
	measurement_role: "unsupported_after",
};
const FOLD_ROUND = {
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
		skill_id: NET_SKILL_ID,
		scaffold_type: "step_by_step_guidance",
		english_tag_key: "STEP_BY_STEP_GUIDANCE",
		renderer_id: "shape",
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
			revision_id: "fold-1",
			skill_id: NET_SKILL_ID,
			prompt_si: "fold",
			game: {
				...CASTLE.game,
				solid_ids: ["cube", "cylinder"],
				net_ids: ["cylinder", "cube"],
			},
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

describe("shape geometry and rules", () => {
	it("folds every net from one base face, each other face turning once", () => {
		for (const solid of ALL as (keyof typeof NETS)[]) {
			const faces = NETS[solid];
			expect(faces.filter((face) => !face.parent)).toHaveLength(1);
			expect(foldSteps(solid)).toHaveLength(faces.length - 1);
		}
		expect(NETS.cube).toHaveLength(6);
		expect(NETS.triangular_pyramid).toHaveLength(4);
	});

	it("picks a random castle kind that differs from the last one", () => {
		expect(missionOrder(null, () => 0)[0]).toBe(NET_SKILL_ID);
		expect(missionOrder(NET_SKILL_ID, () => 0)[0]).not.toBe(NET_SKILL_ID);
	});

	it("lists only the cells the child filled, in the table's order", () => {
		const task = readTask({
			response_kind: "shape_property_table",
			row_ids: ["cylinder", "cube"],
		});
		expect(
			tableResponse(task, {
				cylinder: { faces: 2, vertices: 0, edges: 2 },
				cube: { faces: 6 },
			}),
		).toEqual({
			kind: "shape_property_table",
			rows: [
				{ solid_id: "cylinder", faces: 2, vertices: 0, edges: 2 },
				{ solid_id: "cube", faces: 6, vertices: 0, edges: 0 },
			],
			filled_cells: [
				"cylinder:faces",
				"cylinder:vertices",
				"cylinder:edges",
				"cube:faces",
			],
		});
	});
});

describe("Nimo's Sandcastle", () => {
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

	it("puts nets on the castle's spots, then folds paper with Kiki after a muddle", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		const api = {
			open: vi.fn(async () => ({
				episode_id: "e1",
				status: "active",
				manifest: CASTLE,
			})),
			answerBefore: vi.fn(async () => ({
				episode_id: "e1",
				status: "support_active",
				support: FOLD_ROUND,
				server_score: {
					correct: false,
					presentation_id: CASTLE.presentation_id,
					item_revision_id: CASTLE.revision_id,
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
				<NimoSandcastle
					api={api as never}
					learnerId="00000000-0000-4000-8000-000000000001"
					condition="proposed"
					reducedMotion
					onBack={() => undefined}
					onFailure={() => undefined}
				/>,
			);
		});
		await tap(byStart(host, "මාලිගාව හදමු!"));
		expect(api.open).toHaveBeenCalledWith(
			expect.objectContaining({
				area_id: "G5-AREA-MAT-13",
				atomic_skill_id: NET_SKILL_ID,
			}),
			expect.any(String),
		);
		expect(host.querySelector(".castle-send")).toBeNull();
		// A muddle: the cube's spot gets the cuboid's paper and the other way round.
		for (const net of [1, 2, 4, 3])
			await tap(byLabel(host, `කඩදාසි පතරොම ${net}`));
		await tap(byStart(host, "🚩"));
		const [, body] = api.answerBefore.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(body.constructed_response).toMatchObject({
			kind: "solid_net_match",
			matches: [
				{ solid_id: "cube", net_id: "cuboid" },
				{ solid_id: "cuboid", net_id: "cube" },
				{ solid_id: "cylinder", net_id: "cylinder" },
				{ solid_id: "triangular_pyramid", net_id: "triangular_pyramid" },
			],
		});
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
			host.querySelector("[data-training-place='paper-folding']"),
		).not.toBeNull();
		await tap(byStart(host, "📐"), foldSteps("cylinder").length);
		await tap(byLabel(host, "සිලින්ඩරය"));
		await tap(byStart(host, "📐"), foldSteps("cube").length);
		await tap(byLabel(host, "ඝනකය"));
		expect(host.querySelector(".paper-folding[data-done]")).not.toBeNull();
		await tap(byStart(host, "බලමු!"));
		expect(api.answerSupported).toHaveBeenCalledWith(
			"e1",
			expect.objectContaining({
				constructed_response: expect.objectContaining({
					matches: [
						{ solid_id: "cube", net_id: "cube" },
						{ solid_id: "cylinder", net_id: "cylinder" },
					],
				}),
			}),
			expect.any(String),
		);
		await tap(byStart(host, "මාලිගාවට යමු"));
		expect(api.withdrawSupport).toHaveBeenCalled();
		expect(host.querySelector(".nimo-says-bubble")?.textContent).toContain(
			"අලුත් මාලිගාවක්",
		);
	});
});

describe("Kiki's sand moulds", () => {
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

	it("counts a cylinder: 2 flat faces, no corners, 2 round edges", async () => {
		const onResponse = vi.fn();
		const task = readTask({
			response_kind: "shape_property_table",
			row_ids: ["cylinder"],
		});
		await act(async () =>
			root.render(
				<SandMoulds task={task} evidence={evidence} onResponse={onResponse} />,
			),
		);
		await tap(byStart(host, "👇"), 3);
		expect(host.querySelectorAll(".stamp")).toHaveLength(2);
		await tap(byStart(host, "✓"));
		await tap(byStart(host, "✓"));
		await tap(byLabel(host, "දාරය 1"));
		await tap(byLabel(host, "දාරය 2"));
		await tap(byStart(host, "✓"));
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "shape_property_table",
			rows: [{ solid_id: "cylinder", faces: 2, vertices: 0, edges: 2 }],
			filled_cells: ["cylinder:faces", "cylinder:vertices", "cylinder:edges"],
		});
	});

	it("checks the shelf with the spirit level and the wall with the plumb line", async () => {
		const onResponse = vi.fn();
		const task = readTask({
			response_kind: "orientation_identification",
			example_ids: ["shelf", "wall_edge"],
		});
		await act(async () =>
			root.render(
				<SandMoulds task={task} evidence={evidence} onResponse={onResponse} />,
			),
		);
		await tap(byLabel(host, "වැලි තට්ටුව මට්ටම් කෝදුව"));
		await tap(byLabel(host, "වැලි තට්ටුව ↔ තිරස්"));
		await tap(byLabel(host, "බිත්තියේ දාරය ලඹ නූල"));
		await tap(byLabel(host, "බිත්තියේ දාරය ↕ සිරස්"));
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "orientation_identification",
			selections: [
				{ example_id: "shelf", orientation: "horizontal" },
				{ example_id: "wall_edge", orientation: "vertical" },
			],
		});
	});
});
