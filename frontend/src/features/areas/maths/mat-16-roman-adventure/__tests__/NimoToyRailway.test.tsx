import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NimoToyRailway } from "../NimoToyRailway";
import { PassengerTrain } from "../PassengerTrain";
import { SignMachine } from "../SignMachine";
import {
	fromRoman,
	MATCH_SKILL_ID,
	readTask,
	SUM_SKILL_ID,
	shown,
	signChoices,
	stopChoices,
	toRoman,
	trainTrainingPlace,
} from "../trainRules";

vi.mock("../../../../mobile-learning-flow/landscape/orientation", () => ({
	lockOrientation: vi.fn(async () => true),
}));

const evidence = { reset: vi.fn(), note: vi.fn(), summary: vi.fn() };
const VALUES = [14, 4, 9, 19, 6];
const MATCH = {
	schema_version: "roman-adventure-item-v1",
	chapter: "railway",
	response_kind: "roman_numeral_match",
	round_id: "roman-1-unsupported_before",
	arabic_values: VALUES,
	roman_tiles: ["vi", "xix", "iv", "xiv", "ix"],
};
const SUM = {
	schema_version: "roman-adventure-item-v1",
	chapter: "sign_machine",
	response_kind: "roman_arithmetic",
	problem_id: "calc-7-add-2",
	left_roman: "vii",
	operation: "add",
	right_roman: "ii",
};
const COUNT = {
	schema_version: "roman-adventure-item-v1",
	chapter: "passenger_train",
	response_kind: "emoji_quantity_to_roman",
	group_id: "emoji-1",
	emoji_id: "rabbit",
	emoji_symbol: "🐰",
	quantity: 3,
};
const ROUND = {
	presentation_id: "00000000-0000-4000-8000-0000000000b1",
	revision_id: "G5-MAT-ROMAN-MATCH-01:unsupported_before:1@v1",
	measurement_role: "unsupported_before",
	assistance_state: "none",
	prompt_si: "හැම නැවතුමකටම හරි පාරේ දුම්රිය යවමු!",
	accessibility_label_si: "",
	options: [],
	content_version: "v1",
	game: MATCH,
};
const AFTER = {
	...ROUND,
	presentation_id: "00000000-0000-4000-8000-0000000000a1",
	revision_id: "G5-MAT-ROMAN-MATCH-01:unsupported_after:1@v1",
	measurement_role: "unsupported_after",
};
const MACHINE_ROUND = {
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
		skill_id: SUM_SKILL_ID,
		scaffold_type: "step_by_step_guidance",
		english_tag_key: "STEP_BY_STEP_GUIDANCE",
		renderer_id: "roman",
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
			revision_id: "machine-1",
			skill_id: SUM_SKILL_ID,
			prompt_si: "machine",
			game: SUM,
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

describe("toy railway rules", () => {
	it("knows the canonical numerals 1 to 20 only", () => {
		expect(toRoman(4)).toBe("iv");
		expect(toRoman(19)).toBe("xix");
		expect(fromRoman("XIV")).toBe(14);
		expect(fromRoman("iiii")).toBeNull();
		expect(toRoman(21)).toBe("");
	});

	it("offers three tracks with the right station among them", () => {
		const task = readTask(MATCH);
		for (const [stop, value] of VALUES.entries()) {
			const choices = stopChoices(task, stop);
			expect(new Set(choices).size).toBe(3);
			expect(choices).toContain(toRoman(value));
		}
	});

	it("offers three signs for a count, never IIII", () => {
		for (let count = 2; count <= 10; count++) {
			const choices = signChoices(count);
			expect(choices).toHaveLength(3);
			expect(choices).toContain(toRoman(count));
			expect(choices.every((roman) => fromRoman(roman) !== null)).toBe(true);
		}
		expect(signChoices(6)).toContain("iv");
	});

	it("sends counting to the passenger train and the rest to the sign machine", () => {
		expect(trainTrainingPlace(readTask(COUNT))).toBe("passenger-train");
		expect(trainTrainingPlace(readTask(SUM))).toBe("sign-machine");
		expect(trainTrainingPlace(readTask(MATCH))).toBe("sign-machine");
	});
});

describe("Nimo's Toy Railway", () => {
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

	it("rides to five stations, then builds a sum's sign after a muddle", async () => {
		const api = {
			open: vi.fn(async () => ({
				episode_id: "e1",
				status: "active",
				manifest: ROUND,
			})),
			answerBefore: vi.fn(async () => ({
				episode_id: "e1",
				status: "support_active",
				support: MACHINE_ROUND,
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
				<NimoToyRailway
					api={api as never}
					learnerId="00000000-0000-4000-8000-000000000001"
					condition="proposed"
					reducedMotion
					onBack={() => undefined}
					onFailure={() => undefined}
				/>,
			);
		});
		await tap(byStart(host, "දුම්රිය පදිමු!"));
		expect(api.open).toHaveBeenCalledWith(
			expect.objectContaining({
				area_id: "G5-AREA-MAT-16",
				atomic_skill_id: MATCH_SKILL_ID,
			}),
			expect.any(String),
		);
		const task = readTask(MATCH);
		const picked: string[] = [];
		for (const [stop, value] of VALUES.entries()) {
			expect(host.querySelector(".railway-goal b")?.textContent).toBe(
				String(value),
			);
			// A muddle at the second stop: the train goes to another sign.
			const choices = stopChoices(task, stop);
			const sign =
				stop === 1
					? (choices.find((roman) => roman !== "iv") ?? "")
					: toRoman(value);
			picked.push(sign);
			await tap(byLabel(host, `පාර ${shown(sign)}`));
			await tap(byStart(host, "🚂"));
			await act(async () => vi.advanceTimersByTime(1600));
			await act(async () => vi.advanceTimersByTime(1400));
		}
		await tap(byStart(host, "🚩"));
		const [, body] = api.answerBefore.mock.calls[0] as unknown as [
			string,
			Record<string, unknown>,
		];
		expect(body.constructed_response).toMatchObject({
			kind: "roman_numeral_match",
			round_id: "roman-1-unsupported_before",
			matches: VALUES.map((value, at) => ({
				arabic_value: value,
				selected_roman: picked[at],
			})),
			revisions: 0,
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
			host.querySelector("[data-training-place='sign-machine']"),
		).not.toBeNull();
		await tap(byLabel(host, "වම් පුවරුව වැඩි කරමු"), 7);
		await tap(byLabel(host, "දකුණු පුවරුව වැඩි කරමු"), 2);
		await tap(byLabel(host, "කෑල්ල I"));
		await tap(byLabel(host, "කෑල්ල X"));
		await tap(byStart(host, "🔨"));
		await tap(byStart(host, "බලමු!"));
		expect(api.answerSupported).toHaveBeenCalledWith(
			"e1",
			expect.objectContaining({
				constructed_response: expect.objectContaining({
					kind: "roman_arithmetic",
					left_value_work: 7,
					right_value_work: 2,
					constructed_result_symbols: ["i", "x"],
					final_roman: "ix",
					final_value: 9,
				}),
			}),
			expect.any(String),
		);
		await tap(byStart(host, "දුම්රියට යමු"));
		expect(api.withdrawSupport).toHaveBeenCalled();
		expect(host.querySelector(".nimo-says-bubble")?.textContent).toContain(
			"අලුත් ගමනක්",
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

	it("boards three friends and hangs the III sign", async () => {
		const onResponse = vi.fn();
		await act(async () =>
			root.render(
				<PassengerTrain
					task={readTask(COUNT)}
					evidence={evidence}
					onResponse={onResponse}
				/>,
			),
		);
		for (const friend of [1, 2, 3]) await tap(byLabel(host, `යාළුවා ${friend}`));
		await tap(byLabel(host, "යාළුවා 2 බස්සමු"));
		await tap(byLabel(host, "යාළුවා 2"));
		await tap(byLabel(host, "පුවරුව III"));
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "emoji_quantity_to_roman",
			group_id: "emoji-1",
			emoji_id: "rabbit",
			quantity: 3,
			counted_indices: [0, 2, 1],
			constructed_symbols: ["i", "i", "i"],
			final_roman: "iii",
			interaction_trace: [
				"count:0",
				"count:2",
				"count:1",
				"symbol:i",
				"symbol:i",
				"symbol:i",
			],
			revisions: 1,
		});
	});

	it("stamps a sign for each station number in turn", async () => {
		const onResponse = vi.fn();
		const task = readTask({
			...MATCH,
			arabic_values: [4, 12],
			roman_tiles: ["xii", "iv"],
		});
		await act(async () =>
			root.render(
				<SignMachine task={task} evidence={evidence} onResponse={onResponse} />,
			),
		);
		expect(host.querySelector(".order-number")?.textContent).toBe("4");
		await tap(byLabel(host, "කෑල්ල V"));
		await tap(byLabel(host, "V අයින් කරමු"));
		await tap(byLabel(host, "කෑල්ල I"));
		await tap(byLabel(host, "කෑල්ල V"));
		await tap(byStart(host, "🔨"));
		for (const tile of ["X", "I", "I"])
			await tap(byLabel(host, `කෑල්ල ${tile}`));
		await tap(byStart(host, "🔨"));
		expect(onResponse).toHaveBeenLastCalledWith({
			kind: "roman_numeral_match",
			round_id: "roman-1-unsupported_before",
			matches: [
				{ arabic_value: 4, selected_roman: "iv" },
				{ arabic_value: 12, selected_roman: "xii" },
			],
			interaction_trace: ["match:4:iv", "match:12:xii"],
			revisions: 1,
		});
	});
});
