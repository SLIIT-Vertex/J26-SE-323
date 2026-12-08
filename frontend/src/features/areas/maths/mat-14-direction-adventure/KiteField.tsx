import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { MissionOutcome } from "../../../mobile-learning-flow/landscape/useHardFirstEpisode";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import {
	ArrowPad,
	Art,
	CompassCard,
	colourOf,
	PlantedFlag,
	px,
	RouteLine,
	Say,
	SpotPicture,
	spotPoint,
	useDragDirection,
} from "./kiteParts";
import {
	allFlagsOut,
	type Direction,
	DIRECTION_TO,
	EMPTY_ANSWER,
	giveFlag,
	type KiteAnswer,
	type KiteTask,
	kiteResponse,
	openAsks,
	PLACE_NAMES,
	type Spot,
	spotAt,
	takeFlag,
} from "./kiteRules";
import { kiteSounds } from "./kiteSounds";

/** Nimo stands in the middle of the playground; the places sit round him. */
export const FIELD_CENTRE = [960, 605] as const;
const REACH = 335;
const SIDE = 480;
/** Where the kite waits: just above Nimo's reel. */
const KITE_HOME = [1060, 420] as const;

/**
 * සරුංගලය හරි පාරේ යවමු! Kite day at the village playground. Nimo stands in the middle with the
 * kite's reel; the places (or flag stands) sit round him in all eight directions. Nimo names a
 * direction; the child sends the kite that way with the arrows (or by dragging), and the kite
 * plants that direction's flag on the place there. A flag can be taken back by tapping it. Nothing
 * is checked until every flag is out; then the flags wave and the kite loops, or the string
 * tangles while Nimo thinks.
 */
export function KiteField({
	task,
	prompt,
	returning,
	outcome,
	busy,
	evidence,
	onSubmit,
}: {
	task: KiteTask;
	prompt: string;
	returning: boolean;
	outcome: MissionOutcome;
	busy: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onSubmit(response: ConstructedResponse): void;
}) {
	const playing = outcome === "playing";
	const [answer, setAnswer] = useState<KiteAnswer>(EMPTY_ANSWER);
	const [kiteAt, setKiteAt] = useState<Direction | null>(null);
	const [flight, setFlight] = useState(0);
	const [nudge, setNudge] = useState<string | null>(null);
	const ask = openAsks(task, answer)[0] ?? null;
	const ready = allFlagsOut(task, answer);

	// The kite flies out, then drifts back to Nimo for the next flag.
	useEffect(() => {
		if (!flight) return;
		const home = window.setTimeout(() => setKiteAt(null), 900);
		return () => window.clearTimeout(home);
	}, [flight]);

	const go = (towards: Direction) => {
		if (!playing) return;
		if (!ask) {
			kiteSounds.play("nudge");
			setNudge("හැම කොඩියක්ම දැම්මා! දැන් හරිද බලමු.");
			return;
		}
		const spot = spotAt(task, towards);
		evidence.note("move");
		setKiteAt(towards);
		setFlight((count) => count + 1);
		kiteSounds.play("fly");
		if (!spot?.asked) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge("එතන කොඩියක් දාන්න තැනක් නෑ! වෙන පැත්තක් බලමු.");
			return;
		}
		if (answer.given[spot.id]) {
			kiteSounds.play("nudge", { delay: 0.5 });
			setNudge("එතන දැනටමත් කොඩියක් තියෙනවා. ගන්න ඕන නම් කොඩිය තට්ටු කරන්න.");
			return;
		}
		kiteSounds.play("plant", { delay: 0.55 });
		setNudge(null);
		setAnswer(giveFlag(answer, spot, ask));
	};
	const takeBack = (spot: Spot) => {
		if (!playing || !answer.given[spot.id]) return;
		evidence.note("move");
		kiteSounds.play("back");
		setNudge(null);
		setAnswer(takeFlag(answer, spot));
	};
	const drag = useDragDirection(go, { enabled: playing });

	const said =
		outcome === "correct" ? (
			"හරියටම හරි! හැම කොඩියක්ම හරි තැන!"
		) : outcome === "wrong" ? (
			"අපොයි! සරුංගල් නූල පැටලුණා."
		) : nudge ? (
			nudge
		) : ask ? (
			<>
				{answer.order.length === 0 &&
					`${returning ? "අලුත් සරුංගල් වටයක්! " : ""}${prompt} `}
				<Say>{DIRECTION_TO[ask]}</Say> සරුංගලය යවමු!
			</>
		) : (
			"හැම කොඩියක්ම දැම්මා! හරිද බලමු."
		);
	const kitePoint = kiteAt
		? spotPoint(kiteAt, FIELD_CENTRE, REACH - 70, SIDE - 90)
		: KITE_HOME;

	return (
		<div
			className="kite-field"
			data-kind={task.kind}
			data-outcome={outcome}
			data-ready={ready || undefined}
			{...drag}
		>
			<Art art="cloud1" className="kite-cloud" />
			<Art art="cloud2" className="kite-cloud kite-cloud-2" />
			<p
				className="kite-bubble"
				role="status"
				data-nudge={Boolean(nudge) || undefined}
			>
				{said}
			</p>
			<CompassCard className="kite-compass" />
			{task.spots.map((spot) => {
				const given = answer.given[spot.id];
				if (!given) return null;
				return (
					<RouteLine
						key={spot.id}
						from={FIELD_CENTRE}
						to={spotPoint(spot.at, FIELD_CENTRE, REACH, SIDE)}
						fresh={answer.order.at(-1) === spot.id}
					/>
				);
			})}
			{task.spots.map((spot) => {
				const [x, y] = spotPoint(spot.at, FIELD_CENTRE, REACH, SIDE);
				const given = answer.given[spot.id];
				const name = spot.place
					? (PLACE_NAMES[spot.place] ?? spot.place)
					: spot.id;
				return (
					<div
						key={spot.id}
						className="kite-spot"
						data-at={spot.at}
						data-asked={spot.asked || undefined}
						style={{ left: px(x), top: px(y) }}
					>
						<SpotPicture spot={spot} />
						{given && (
							<button
								type="button"
								className="spot-flag"
								aria-label={`${name} කොඩිය`}
								disabled={!playing}
								onClick={() => takeBack(spot)}
							>
								<PlantedFlag
									direction={given}
									colour={colourOf(task, given)}
									waving={outcome === "correct"}
								/>
							</button>
						)}
					</div>
				);
			})}
			<Art
				art={
					outcome === "correct"
						? "nimoCheer"
						: outcome === "wrong"
							? "nimoThink"
							: "nimoKite"
				}
				className="field-nimo"
			/>
			<span
				className="kite-flyer"
				data-out={Boolean(kiteAt) || undefined}
				data-tangled={outcome === "wrong" || undefined}
				data-loop={outcome === "correct" || undefined}
				style={{ left: px(kitePoint[0]), top: px(kitePoint[1]) }}
				aria-hidden="true"
			>
				<Art art="kite" className="kite-art" />
			</span>
			<ArrowPad
				disabled={!playing}
				middle={<Art art="kite" className="arrow-pad-kite" />}
				onGo={go}
			/>
			{answer.order.length === 0 && playing && (
				<Art art="handSwipe" className="kite-hand" />
			)}
			{ready && (
				<button
					type="button"
					className="game-action kite-send"
					disabled={busy || !playing}
					onClick={() => {
						kiteSounds.play("pop");
						onSubmit(kiteResponse(task, answer));
					}}
				>
					🪁 හරිද බලමු!
				</button>
			)}
		</div>
	);
}
