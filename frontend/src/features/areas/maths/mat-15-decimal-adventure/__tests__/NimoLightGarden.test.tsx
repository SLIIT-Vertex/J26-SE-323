import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FireflyLantern } from "../FireflyLantern";
import { LightPath } from "../LightPath";
import {
	lightTrainingPlace,
	missionOrder,
	READ_SKILL_ID,
	readTask,
	SHADE_SKILL_ID,
	TO_DECIMAL_SKILL_ID,
	TO_FRACTION_SKILL_ID,
	toFractionResponse,
} from "../lightRules";
import { NimoLightGarden } from "../NimoLightGarden";

vi.mock("../../../../mobile-learning-flow/landscape/orientation", () => ({
	lockOrientation: vi.fn(async () => true),
}));

const evidence = { reset: vi.fn(), note: vi.fn(), summary: vi.fn() };
const TO_DECIMAL = {
	schema_version: "decimal-adventure-item-v1",
	chapter: "light_path",
	response_kind: "tenths_fraction_to_decimal",
	numerator: 7,
	denominator: 10,
	fixed_whole_digit: 0,
};
const TO_FRACTION = {
	schema_version: "decimal-adventure-item-v1",
	chapter: "light_path",
	response_kind: "decimal_to_tenths_fraction",
	decimal_tenths: 4,
	decimal_value: "0.4",
	fraction_bar_present: true,
};
const READING = {
	schema_version: "decimal-adventure-item-v1",
	chapter: "light_path",
	response_kind: "decimal_reading_match",
	decimal_tenths: [3, 8],
	reading_tiles: [
		{ reading_id: "reading-8", label_si: "බින්දුවයි දශම අට" },
		{ reading_id: "reading-3", label_si: "බින්දුවයි දශම තුන" },
	],
};
const SHADING = {
	schema_version: "decimal-adventure-item-v1",
	chapter: "lantern_wheel",
	response_kind: "decimal_tenths_shading",
	decimal_tenths: 3,
	representation: "rectangle",
	total_parts: 10,
};
const ROUND = {
	presentation_id: "00000000-0000-4000-8000-0000000000b1",
	revision_id: "G5-MAT-TENTHS-TO-DECIMAL-01:unsupported_before:1@v1",
	measurement_role: "unsupported_before",
	assistance_state: "none",
	prompt_si: "මේ භාගය දශමයක් කරමු! හරි ගලට පනිමු.",
	accessibility_label_si: "",
	options: [],
	content_version: "v1",
	game: TO_DECIMAL,
};
const AFTER = {
	...ROUND,
	presentation_id: "00000000-0000-4000-8000-0000000000a1",
	revision_id: "G5-MAT-TENTHS-TO-DECIMAL-01:unsupported_after:1@v1",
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
		skill_id: TO_FRACTION_SKILL_ID,
		scaffold_type: "step_by_step_guidance",
		english_tag_key: "STEP_BY_STEP_GUIDANCE",
		renderer_id: "decimal",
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
			skill_id: TO_FRACTION_SKILL_ID,
			prompt_si: "wheel",
			game: TO_FRACTION,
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

describe("light garden rules", () => {
	it("reads every kind of decimal task", () => {
		expect(readTask(TO_DECIMAL)).toMatchObject({
			kind: "toDecimal",
			tenths: 7,
		});
		expect(readTask(TO_FRACTION)).toMatchObject({
			kind: "toFraction",
			tenths: 4,
		});
		expect(readTask(READING)).toMatchObject({
			kind: "read",
			digits: [3, 8],
			readings: [
				{ id: "reading-8", digit: 8 },
				{ id: "reading-3", digit: 3 },
			],
		});
		expect(readTask(SHADING)).toMatchObject({ kind: "shade", tenths: 3 });
	});

	it("picks a random path kind, never the last one, with shading last", () => {
		expect(missionOrder(null, () => 0)[0]).toBe(TO_DECIMAL_SKILL_ID);
		expect(missionOrder(TO_DECIMAL_SKILL_ID, () => 0)[0]).not.toBe(
			TO_DECIMAL_SKILL_ID,
		);
		expect(missionOrder(null).at(-1)).toBe(SHADE_SKILL_ID);
		expect(missionOrder(null)).toContain(READ_SKILL_ID);
	});

	it("sends counting to the fireflies and decimal words to the wheel", () => {
		expect(lightTrainingPlace(readTask(SHADING))).toBe("firefly-lantern");
		expect(
			lightTrainingPlace(readTask({ ...SHADING, representation: "circle" })),
		).toBe("lantern-wheel");
		expect(lightTrainingPlace(readTask(TO_FRACTION))).toBe("lantern-wheel");
		expect(lightTrainingPlace(readTask(READING))).toBe("firefly-lantern");
	});

	it("keeps each part of the fraction once in the order the child filled it", () => {
		expect(
			toFractionResponse(
				readTask(TO_FRACTION),
				4,
				10,
				["denominator", "numerator", "denominator"],
				[],
			),
		).toMatchObject({ input_order: ["denominator", "numerator"] });
	});
});

describe("Nimo's Light Garden", () => {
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

	it("jumps to a stone for 7/10, then lights the wheel after a muddle", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0);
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
				<NimoLightGarden
					api={api as never}
					learnerId="00000000-0000-4000-8000-000000000001"
					condition="proposed"
					reducedMotion
					onBack={() => undefined}
					onFailure={() => undefined}
				/>,
			);
		});
		await tap(byStart(host, "පහන් පත්තු කරමු!"));
		expect(api.open).toHaveBeenCalledWith(
			expect.objectContaining({
				area_id: "G5-AREA-MAT-15",
				atomic_skill_id: TO_DECIMAL_SKILL_ID,
			}),
			expect.any(String),
		);
		expect(host.querySelector(".path-send")).toBeNull();
		// A muddle: Nimo lands on 0.6.
		await tap(byLabel(host, "ගල 0.6"));
		expect(host.querySelector(".sign-answer")?.textContent).toBe("0.6");
		await tap(byStart(host, "✨"));
		const [, body] = api.answerBefore.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(body.constructed_response).toMatchObject({
			kind: "tenths_fraction_to_decimal",
			numerator: 7,
			denominator: 10,
			fixed_whole_digit: 0,
			entered_tenths_digit: 6,
			decimal_value: "0.6",
			input_trace: ["tenths:6"],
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
			host.querySelector("[data-training-place='lantern-wheel']"),
		).not.toBeNull();
		for (const part of [1, 2, 3, 4]) await tap(byLabel(host, `කොටස ${part}`));
		await tap(byLabel(host, "යට 10"));
		await tap(byStart(host, "බලමු!"));
		expect(api.answerSupported).toHaveBeenCalledWith(
			"e1",
			expect.objectContaining({
				constructed_response: expect.objectContaining({
					kind: "decimal_to_tenths_fraction",
					decimal_tenths: 4,
					entered_numerator: 4,
					entered_denominator: 10,
					input_order: ["numerator", "denominator"],
				}),
			}),
			expect.any(String),
		);
		await tap(byStart(host, "එළි පාරට යමු"));
		expect(api.withdrawSupport).toHaveBeenCalled();
		expect(host.querySelector(".nimo-says-bubble")?.textContent).toContain(
			"අලුත් එළි පාරක්",
		);
	});
});

describe("the path's other kinds and the firefly lantern", () => {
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

	const path = (game: Record<string, unknown>, onSubmit = vi.fn()) =>
		act(async () =>
			root.render(
				<LightPath
					task={readTask(game)}
					prompt="x"
					returning={false}
					outcome="playing"
					busy={false}
					evidence={evidence}
					onSubmit={onSubmit}
				/>,
			),
		);

	it("writes 0.4 as a fraction with the digit and chip buttons", async () => {
		const onSubmit = vi.fn();
		await path(TO_FRACTION, onSubmit);
		await tap(byLabel(host, "යට 100"));
		await tap(byLabel(host, "උඩ 4"));
		await tap(byStart(host, "✨"));
		expect(onSubmit).toHaveBeenCalledWith({
			kind: "decimal_to_tenths_fraction",
			decimal_tenths: 4,
			entered_numerator: 4,
			entered_denominator: 100,
			fraction_bar_present: true,
			input_order: ["denominator", "numerator"],
			input_trace: ["denominator:100", "numerator:4"],
		});
	});

	it("lights the lamp each reading names and lets one be taken back", async () => {
		const onSubmit = vi.fn();
		await path(READING, onSubmit);
		expect(host.querySelector(".sign-reading")?.textContent).toBe(
			"බින්දුවයි දශම අට",
		);
		await tap(byLabel(host, "ගල 0.5"));
		expect(host.querySelector(".nimo-says-bubble")?.textContent).toContain(
			"පහනක් නෑ",
		);
		await tap(byLabel(host, "ගල 0.3"));
		await tap(byLabel(host, "පහන 0.3"));
		await tap(byLabel(host, "ගල 0.8"));
		await tap(byLabel(host, "ගල 0.3"));
		await tap(byStart(host, "✨"));
		expect(onSubmit).toHaveBeenCalledWith({
			kind: "decimal_reading_match",
			matches: [
				{ decimal_tenths: 8, reading_id: "reading-8" },
				{ decimal_tenths: 3, reading_id: "reading-3" },
			],
			interaction_trace: ["match:8:reading-8", "match:3:reading-3"],
			revisions: 1,
		});
	});

	it("puts fireflies in three boxes to shade 0.3", async () => {
		const onResponse = vi.fn();
		await act(async () =>
			root.render(
				<FireflyLantern
					task={readTask(SHADING)}
					evidence={evidence}
					onResponse={onResponse}
				/>,
			),
		);
		for (const box of [1, 2, 3, 4]) await tap(byLabel(host, `කොටුව ${box}`));
		await tap(byLabel(host, "කොටුව 4"));
		expect(host.querySelectorAll(".box-firefly")).toHaveLength(3);
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "decimal_tenths_shading",
			representation: "rectangle",
			decimal_tenths: 3,
			selected_part_indices: [0, 1, 2],
			selected_count: 3,
			total_parts: 10,
			interaction_trace: [
				"toggle:0:on",
				"toggle:1:on",
				"toggle:2:on",
				"toggle:3:on",
				"toggle:3:off",
			],
			revisions: 1,
		});
	});
});
