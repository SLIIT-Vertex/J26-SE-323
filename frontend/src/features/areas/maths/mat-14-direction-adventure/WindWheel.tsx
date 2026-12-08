import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import {
	Art,
	colourOf,
	FlyingKite,
	NimoSays,
	PlantedFlag,
	px,
	RouteLine,
	Say,
	SpotPicture,
	spotPoint,
} from "./kiteParts";
import {
	allFlagsOut,
	type Direction,
	DIRECTION_NAMES,
	DIRECTION_TO,
	DIRECTIONS,
	directionOfDrag,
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

/** The wheel's middle on the board, how far its words sit, and how far the flags stand. */
const HUB = [420, 520] as const;
const WORDS = 225;
const REACH = 320;
const SIDE = 330;

/** Each diagonal sits between two main directions. */
const BETWEEN: Partial<Record<Direction, string>> = {
	north_east: "ඊසාන තියෙන්නේ උතුරයි නැගෙනහිරයි අතරේ.",
	south_east: "ගිනිකොණ තියෙන්නේ දකුණයි නැගෙනහිරයි අතරේ.",
	south_west: "නිරිත තියෙන්නේ දකුණයි බස්නාහිරයි අතරේ.",
	north_west: "වයඹ තියෙන්නේ උතුරයි බස්නාහිරයි අතරේ.",
};

/** The finished board a worked example shows: every flag on its own direction. */
const solved = (task: KiteTask): KiteAnswer => ({
	given: Object.fromEntries(
		task.spots.filter((spot) => spot.asked).map((spot) => [spot.id, spot.at]),
	),
	order: task.spots.filter((spot) => spot.asked).map((spot) => spot.id),
	revisions: 0,
});

/**
 * හුළං රෝදේ කරකවමු! A big wind wheel in the playground with all eight directions written round
 * it. Nimo names a direction; the child turns the wheel's pointer there (drag it, or the turn
 * buttons) and blows the wind: the kite flies that way and plants that direction's flag.
 */
export function WindWheel({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const [answer, setAnswer] = useState<KiteAnswer>(() =>
		demo ? solved(task) : EMPTY_ANSWER,
	);
	const [turn, setTurn] = useState(0);
	const [blown, setBlown] = useState(0);
	const [nudge, setNudge] = useState<string | null>(null);
	const wheel = useRef<HTMLDivElement>(null);
	const ask = openAsks(task, answer)[0] ?? null;
	const done = allFlagsOut(task, answer);
	const pointing = DIRECTIONS[((turn % 8) + 8) % 8] as Direction;

	useEffect(() => {
		onResponse(demo || !done ? null : kiteResponse(task, answer));
	}, [demo, done, task, answer, onResponse]);

	const turnBy = (step: number) => {
		if (demo) return;
		kiteSounds.play("turn");
		setNudge(null);
		setTurn((value) => value + step);
	};
	const aim = (event: PointerEvent) => {
		if (demo || !wheel.current || event.buttons === 0) return;
		const box = wheel.current.getBoundingClientRect();
		const direction = directionOfDrag(
			event.clientX - (box.left + box.width / 2),
			event.clientY - (box.top + box.height / 2),
		);
		if (!direction || direction === pointing) return;
		kiteSounds.play("turn");
		setNudge(null);
		setTurn(DIRECTIONS.indexOf(direction));
	};
	const blow = () => {
		if (demo || !ask) return;
		evidence.note("move");
		kiteSounds.play("wind");
		setBlown((count) => count + 1);
		const spot = spotAt(task, pointing);
		if (!spot?.asked) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge(
				`ඒ ${DIRECTION_NAMES[pointing]}. එහෙ කොඩි තැනක් නෑ! ${DIRECTION_TO[ask]} හරවමු.`,
			);
			return;
		}
		if (answer.given[spot.id]) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge("එතන දැනටමත් කොඩියක් තියෙනවා! වෙන පැත්තක් බලමු.");
			return;
		}
		kiteSounds.play("plant", { delay: 0.6 });
		setNudge(null);
		setAnswer(giveFlag(answer, spot, ask));
	};

	const said = demo ? (
		"හුළං රෝදේ හැම දිශාවකටම කොඩියක් දැම්මා!"
	) : nudge ? (
		nudge
	) : ask ? (
		<>
			හුළං රෝදේ <Say>{DIRECTION_TO[ask]}</Say> හරවමු!
			{hint && BETWEEN[ask] ? ` ${BETWEEN[ask]}` : ""}
		</>
	) : (
		"හැම කොඩියක්ම දැම්මා! දැන් බලමු."
	);
	const last = answer.order.at(-1);
	const lastSpot = task.spots.find((spot) => spot.id === last);

	return (
		<div
			className="wind-wheel-game kite-board"
			data-demo={demo || undefined}
			data-done={done || undefined}
		>
			<NimoSays mood={nudge ? "think" : done ? "cheer" : "idle"}>
				{said}
			</NimoSays>
			<div className="kite-arena">
				{lastSpot && blown > 0 && (
					<RouteLine
						key={blown}
						from={HUB}
						to={spotPoint(lastSpot.at, HUB, REACH, SIDE)}
						fresh
					/>
				)}
				{task.spots.map((spot) => {
					const [x, y] = spotPoint(spot.at, HUB, REACH, SIDE);
					const given = answer.given[spot.id];
					return (
						<div
							key={spot.id}
							className="kite-spot board-spot"
							data-at={spot.at}
							data-asked={spot.asked || undefined}
							style={{ left: px(x), top: px(y) }}
						>
							<SpotPicture spot={spot} />
							{given && (
								<span className="spot-flag">
									<PlantedFlag
										direction={given}
										colour={colourOf(task, given)}
									/>
								</span>
							)}
						</div>
					);
				})}
				<div
					ref={wheel}
					className="wheel"
					data-spinning={blown || undefined}
					key={`wheel-${blown}`}
					style={{ left: px(HUB[0]), top: px(HUB[1]) }}
					onPointerDown={aim}
					onPointerMove={aim}
				>
					<Art art="windWheel" className="wheel-art" />
					<span
						className="wheel-pointer"
						style={{
							transform: `translate(-50%, -50%) rotate(${turn * 45}deg)`,
						}}
					>
						<Art art="wheelPointer" className="wheel-pointer-art" />
					</span>
				</div>
				{DIRECTIONS.map((direction) => {
					const [x, y] = spotPoint(direction, HUB, WORDS * 0.8, WORDS);
					return (
						<span
							key={direction}
							className="wheel-word"
							data-pointed={(!demo && pointing === direction) || undefined}
							data-ghost={(hint && ask === direction) || undefined}
							style={{ left: px(x), top: px(y) }}
						>
							{DIRECTION_NAMES[direction]}
						</span>
					);
				})}
				{blown > 0 && (
					<FlyingKite
						key={`kite-${blown}`}
						from={HUB}
						to={spotPoint(pointing, HUB, REACH - 60, SIDE - 70)}
					/>
				)}
				{!demo && blown === 0 && <Art art="handTurn" className="wheel-hand" />}
			</div>
			{!demo && (
				<div className="wheel-buttons">
					<button
						type="button"
						className="wheel-turn"
						aria-label="වමට කරකවමු"
						onClick={() => turnBy(-1)}
					>
						↶
					</button>
					<button
						type="button"
						className="wheel-blow"
						disabled={!ask}
						data-ghost={(hint && ask === pointing) || undefined}
						onClick={blow}
					>
						💨 යවමු!
					</button>
					<button
						type="button"
						className="wheel-turn"
						aria-label="දකුණතට කරකවමු"
						onClick={() => turnBy(1)}
					>
						↷
					</button>
				</div>
			)}
		</div>
	);
}
