import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { FLAG_COLOURS, flagUrl } from "./kiteArt";
import {
	ArrowPad,
	Art,
	CompassCard,
	colourOf,
	PlantedFlag,
	px,
	Say,
	SpotPicture,
	spotPoint,
	useDragDirection,
} from "./kiteParts";
import {
	allFlagsOut,
	type Direction,
	DIRECTION_TO,
	DIRECTIONS,
	EMPTY_ANSWER,
	giveFlag,
	type KiteAnswer,
	type KiteTask,
	kiteResponse,
	openAsks,
	spotAt,
} from "./kiteRules";
import { kiteSounds } from "./kiteSounds";

type BoardProps = {
	task: KiteTask;
	demo?: boolean;
	hint?: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onResponse(response: ConstructedResponse | null): void;
};

/** Nimo's spot in the middle of the board, and how far the flags stand. */
const MIDDLE = [400, 540] as const;
const REACH = 280;
const SIDE = 310;

const solved = (task: KiteTask): KiteAnswer => ({
	given: Object.fromEntries(
		task.spots.filter((spot) => spot.asked).map((spot) => [spot.id, spot.at]),
	),
	order: task.spots.filter((spot) => spot.asked).map((spot) => spot.id),
	revisions: 0,
});

/**
 * කොඩි ළඟට යමු! Nimo stands in the middle of the playground with flags round him. Nimo names a
 * main direction; the child swipes (or taps an arrow) and Nimo runs that way and picks up the flag
 * there, which then shows the direction's name.
 */
export function FlagRun({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const [answer, setAnswer] = useState<KiteAnswer>(() =>
		demo ? solved(task) : EMPTY_ANSWER,
	);
	const [runTo, setRunTo] = useState<Direction | null>(null);
	const [runs, setRuns] = useState(0);
	const [nudge, setNudge] = useState<string | null>(null);
	const ask = openAsks(task, answer)[0] ?? null;
	const done = allFlagsOut(task, answer);

	useEffect(() => {
		onResponse(demo || !done ? null : kiteResponse(task, answer));
	}, [demo, done, task, answer, onResponse]);

	// Nimo runs out, then back to the middle.
	useEffect(() => {
		if (!runs) return;
		const home = window.setTimeout(() => setRunTo(null), 1100);
		return () => window.clearTimeout(home);
	}, [runs]);

	const run = (towards: Direction) => {
		if (demo || !ask) return;
		evidence.note("move");
		kiteSounds.play("step");
		kiteSounds.play("step", { delay: 0.25 });
		setRunTo(towards);
		setRuns((count) => count + 1);
		const spot = spotAt(task, towards);
		if (!spot?.asked) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge("අපොයි! එහෙ කොඩියක් නෑ. ආපහු බලමු.");
			return;
		}
		if (answer.given[spot.id]) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge("ඒ කොඩිය දැනටමත් ගත්තා! වෙන පැත්තක් බලමු.");
			return;
		}
		kiteSounds.play("collect", { delay: 0.6 });
		setNudge(null);
		setAnswer(giveFlag(answer, spot, ask));
	};
	const drag = useDragDirection(run, { four: true, enabled: !demo });

	const said = demo ? (
		"හැම කොඩියක්ම ගත්තා! උතුර උඩ, දකුණ පහළ."
	) : nudge ? (
		nudge
	) : ask ? (
		<>
			<Say>{DIRECTION_TO[ask]}</Say> දුවමු! එහෙ කොඩිය ගමු.
		</>
	) : (
		"හරියටම හරි! හැම කොඩියක්ම ගත්තා!"
	);
	const nimoAt = runTo
		? spotPoint(runTo, MIDDLE, REACH - 70, SIDE - 80)
		: MIDDLE;

	return (
		<div
			className="flag-run kite-board"
			data-demo={demo || undefined}
			data-done={done || undefined}
			{...drag}
		>
			<p className="kite-bubble board-bubble" role="status">
				{said}
			</p>
			<div className="kite-arena">
				<CompassCard className="board-compass" />
				{task.spots.map((spot) => {
					const [x, y] = spotPoint(spot.at, MIDDLE, REACH, SIDE);
					const given = answer.given[spot.id];
					const waiting =
						FLAG_COLOURS[DIRECTIONS.indexOf(spot.at) % FLAG_COLOURS.length];
					return (
						<div
							key={spot.id}
							className="kite-spot board-spot"
							data-at={spot.at}
							data-asked={spot.asked || undefined}
							data-taken={Boolean(given) || undefined}
							data-place={spot.place ? true : undefined}
							style={{ left: px(x), top: px(y) }}
						>
							{spot.place ? <SpotPicture spot={spot} /> : null}
							{given ? (
								<span className="spot-flag">
									<PlantedFlag
										direction={given}
										colour={colourOf(task, given)}
										waving
									/>
								</span>
							) : spot.asked && !spot.place ? (
								<img
									className="waiting-flag"
									src={flagUrl(waiting ?? "red")}
									alt=""
								/>
							) : null}
						</div>
					);
				})}
				<span
					className="run-nimo"
					data-running={Boolean(runTo) || undefined}
					data-facing={runTo === "west" ? "left" : undefined}
					style={{ left: px(nimoAt[0]), top: px(nimoAt[1]) }}
				>
					<Art
						art={runTo ? "nimoRun" : done ? "nimoCheer" : "nimoIdle"}
						className="run-nimo-art"
					/>
				</span>
				{!demo && runs === 0 && <Art art="handSwipe" className="run-hand" />}
			</div>
			{!demo && (
				<ArrowPad four ghost={hint ? ask : null} disabled={!ask} onGo={run} />
			)}
		</div>
	);
}
