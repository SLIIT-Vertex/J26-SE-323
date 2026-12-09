import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AreaGameProps } from "../../../areas/registry";
import { GameStoryCard } from "../GameStoryCard";
import { type TripArt, TripFinale, TripScene } from "../TripScene";
import { useHardFirstEpisode } from "../useHardFirstEpisode";

const ART: TripArt = {
	backdrop: "/bg.webp",
	pieces: ["/a.webp", "/b.webp", "/c.webp"],
	finaleTitle: "Trip done",
	finaleLines: ["All three pieces!"],
};

const MANIFEST = {
	presentation_id: "p1",
	revision_id: "r1",
	measurement_role: "unsupported_before",
};

function Harness({ api, onBack }: Pick<AreaGameProps, "api" | "onBack">) {
	const episode = useHardFirstEpisode({
		api,
		learnerId: "learner",
		condition: "adaptive" as AreaGameProps["condition"],
		onFailure: (error) => {
			throw error;
		},
		areaId: "AREA",
		skillId: "SKILL",
	});
	const scene = <TripScene trip={episode.trip} art={ART} />;
	const next = () => void episode.startMission();
	return (
		<div data-phase={episode.phase}>
			{episode.phase === "mission" && (
				<button
					type="button"
					onClick={() =>
						void episode.submitMission(
							{} as Parameters<typeof episode.submitMission>[0],
						)
					}
				>
					answer
				</button>
			)}
			{["story", "victory", "rest"].includes(episode.phase) && (
				<GameStoryCard
					title={episode.phase}
					image="/nimo.webp"
					lines={[]}
					scene={scene}
					action="next"
					onAction={next}
				/>
			)}
			{episode.phase === "finale" && (
				<TripFinale trip={episode.trip} art={ART} onDone={onBack} />
			)}
		</div>
	);
}

describe("a game visit is a short trip that ends", () => {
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
	});

	const button = (text: string) => {
		const found = [...host.querySelectorAll("button")].find(
			(element) => element.textContent?.trim() === text,
		);
		if (!found) throw new Error(`missing ${text}`);
		return found;
	};
	const press = async (text: string) => {
		await act(async () => button(text).click());
	};
	const phase = () =>
		host.querySelector("[data-phase]")?.getAttribute("data-phase");
	const slots = () =>
		[...host.querySelectorAll("[data-trip-result]")].map((slot) =>
			slot.getAttribute("data-trip-result"),
		);

	it("fills one piece per finished mission, then ends on the finale and goes back to the games", async () => {
		const answers = [true, false, true];
		const api = {
			open: vi.fn(async () => ({ episode_id: "e1", manifest: MANIFEST })),
			answerBefore: vi.fn(async () => ({
				episode_id: "e1",
				status: "completed",
				server_score: {
					correct: answers.shift(),
					presentation_id: MANIFEST.presentation_id,
					item_revision_id: MANIFEST.revision_id,
				},
			})),
		} as unknown as AreaGameProps["api"];
		const onBack = vi.fn();
		await act(async () => root.render(<Harness api={api} onBack={onBack} />));

		expect(slots()).toEqual(["waiting", "waiting", "waiting"]);

		const finishMission = async () => {
			await press("next");
			await press("answer");
			await act(async () => vi.advanceTimersByTime(2000));
		};

		await finishMission();
		expect(phase()).toBe("victory");
		expect(slots()).toEqual(["solved", "waiting", "waiting"]);

		await finishMission();
		expect(phase()).toBe("rest");
		expect(slots()).toEqual(["solved", "tried", "waiting"]);

		await finishMission();
		expect(phase()).toBe("finale");
		expect(slots()).toEqual(["solved", "tried", "solved"]);
		expect(host.textContent).toContain("Trip done");
		expect(host.textContent).not.toContain("next");

		const leave = button("වෙනත් ක්‍රීඩාවක් තෝරමු");
		expect(leave.disabled).toBe(true);
		await act(async () => vi.advanceTimersByTime(1000));
		expect(leave.disabled).toBe(false);
		await press("වෙනත් ක්‍රීඩාවක් තෝරමු");
		expect(onBack).toHaveBeenCalledTimes(1);
		expect(api.open).toHaveBeenCalledTimes(3);
	});
});
