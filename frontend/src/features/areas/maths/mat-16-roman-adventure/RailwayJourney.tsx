import { type CSSProperties, useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { MissionOutcome } from "../../../mobile-learning-flow/landscape/useHardFirstEpisode";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { PassengerTrain } from "./PassengerTrain";
import { SignMachine } from "./SignMachine";
import { Art, NimoSays, RomanSign } from "./trainParts";
import {
	matchResponse,
	shown,
	stopChoices,
	type TrainTask,
} from "./trainRules";
import { trainSounds } from "./trainSounds";

type Point = readonly [number, number];

/** The three stations, the junction they branch from, and where the train waits. */
const STATION_X = [520, 960, 1400] as const;
const STATION_Y = 330;
const TRACK_END_Y = 500;
const JUNCTION: Point = [960, 880];
const TRAIN_HOME: Point = [330, 880];
const RIDE_MS = 1500;
const ARRIVE_MS = 1300;

/** A track from the junction up to a station, as a cubic curve. */
const trackCurve = (station: number): [Point, Point, Point, Point] => {
	const x = STATION_X[station] ?? 960;
	return [JUNCTION, [960, 720], [x, 700], [x, TRACK_END_Y]];
};

function bezier([a, b, c, d]: [Point, Point, Point, Point], t: number): Point {
	const u = 1 - t;
	return [
		u ** 3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t ** 3 * d[0],
		u ** 3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t ** 3 * d[1],
	];
}

/** Two rails either side of a curve, and the sleepers across it. */
function rails(curve: [Point, Point, Point, Point]) {
	const steps = 28;
	const points = Array.from({ length: steps + 1 }, (_, at) =>
		bezier(curve, at / steps),
	);
	const side = (offset: number) =>
		points
			.map((point, at) => {
				const next = points[Math.min(at + 1, steps)] as Point;
				const prev = points[Math.max(at - 1, 0)] as Point;
				const dx = next[0] - prev[0];
				const dy = next[1] - prev[1];
				const length = Math.hypot(dx, dy) || 1;
				return `${(point[0] - (dy / length) * offset).toFixed(1)},${(point[1] + (dx / length) * offset).toFixed(1)}`;
			})
			.join(" ");
	const sleepers = points
		.filter((_, at) => at % 2 === 0)
		.map((point, at, all) => {
			const next = all[Math.min(at + 1, all.length - 1)] as Point;
			const prev = all[Math.max(at - 1, 0)] as Point;
			const dx = next[0] - prev[0];
			const dy = next[1] - prev[1];
			const length = Math.hypot(dx, dy) || 1;
			const nx = (-dy / length) * 30;
			const ny = (dx / length) * 30;
			return `M${(point[0] - nx).toFixed(1)} ${(point[1] - ny).toFixed(1)}L${(point[0] + nx).toFixed(1)} ${(point[1] + ny).toFixed(1)}`;
		});
	return { left: side(-16), right: side(16), sleepers: sleepers.join("") };
}

const TRACKS = [0, 1, 2].map((station) => rails(trackCurve(station)));
const MAIN = rails([[0, 880], [320, 880], [640, 880], JUNCTION]);

type Ride = "waiting" | "riding" | "arrived";

/**
 * දුම්රියට හරි පාර පෙන්වමු! Nimo's toy train rides from stop to stop. At each junction three
 * tracks lead to three stations with numeral signs; Nimo says which station number is next. The
 * child sets the points (tap a station, or the lever) and sends the train; friends hop on at the
 * station. Nothing is checked until the journey's last stop.
 */
export function RailwayJourney({
	task,
	prompt,
	returning,
	outcome,
	busy,
	evidence,
	onSubmit,
}: {
	task: TrainTask;
	prompt: string;
	returning: boolean;
	outcome: MissionOutcome;
	busy: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onSubmit(response: ConstructedResponse): void;
}) {
	const playing = outcome === "playing";
	const [chosen, setChosen] = useState<string[]>([]);
	const [track, setTrack] = useState<number | null>(null);
	const [ride, setRide] = useState<Ride>("waiting");
	const stop = chosen.length - (ride === "waiting" ? 0 : 1);
	const value = task.values[stop] ?? null;
	const choices = value !== null ? stopChoices(task, stop) : [];
	const journeyDone = chosen.length >= task.values.length && ride === "waiting";
	const mood =
		outcome === "correct" ? "cheer" : outcome === "wrong" ? "think" : "idle";

	useEffect(() => {
		if (ride === "waiting") return;
		const next = window.setTimeout(
			() => {
				if (ride === "riding") {
					trainSounds.play("arrive");
					trainSounds.play("hop", { delay: 0.3 });
					setRide("arrived");
				} else {
					setRide("waiting");
					setTrack(null);
				}
			},
			ride === "riding" ? RIDE_MS : ARRIVE_MS,
		);
		return () => window.clearTimeout(next);
	}, [ride]);

	const pick = (station: number) => {
		if (!playing || ride !== "waiting" || journeyDone) return;
		evidence.note("move");
		trainSounds.play("lever");
		setTrack(station);
	};
	const pull = () => pick(track === null ? 0 : (track + 1) % 3);
	const go = () => {
		if (!playing || track === null || ride !== "waiting") return;
		evidence.note("move");
		trainSounds.play("whistle");
		trainSounds.play("chug", { delay: 0.2 });
		trainSounds.play("chug", { delay: 0.7 });
		setChosen([...chosen, choices[track] ?? ""]);
		setRide("riding");
	};

	const trainAt: Point =
		ride === "waiting" || track === null
			? TRAIN_HOME
			: [STATION_X[track] ?? 960, TRACK_END_Y + 100];
	const said =
		outcome === "correct"
			? "හරියටම හරි! හැම නැවතුමකටම ගියා!"
			: outcome === "wrong"
				? "අපොයි! දුම්රිය පාර වැරදුණා."
				: journeyDone
					? "ගමන ඉවරයි! දැන් බලමු."
					: ride === "arrived"
						? "නැවතුමට ආවා! යාළුවෝ නැග්ගා."
						: track !== null
							? "හරි පාරද? දැන් දුම්රිය යවමු!"
							: `${chosen.length === 0 ? `${returning ? "අලුත් ගමනක්! " : ""}${prompt} ` : ""}${value} වැනි නැවතුමට යමු!`;

	return (
		<div
			className="railway"
			data-outcome={outcome}
			data-ride={ride}
			data-done={journeyDone || undefined}
		>
			<NimoSays mood={mood} className="railway-nimo">
				{said}
			</NimoSays>
			{value !== null && !journeyDone && (
				<div className="railway-goal" aria-hidden="true">
					<small>නැවතුම</small>
					<b>{value}</b>
				</div>
			)}
			<ol className="railway-stops">
				{task.values.map((stopValue, at) => (
					<li
						key={stopValue}
						data-now={(at === stop && !journeyDone) || undefined}
						data-done={at < chosen.length || undefined}
					>
						<Art art="marker" className="stop-marker" />
						{at < chosen.length ? <b>{shown(chosen[at] ?? "")}</b> : null}
					</li>
				))}
			</ol>
			<svg
				className="railway-tracks"
				viewBox="0 0 1920 1080"
				aria-hidden="true"
			>
				{[MAIN, ...TRACKS].map((rail, at) => (
					<g
						key={at === 0 ? "main" : `track-${at - 1}`}
						className="rail"
						data-set={(at > 0 && track === at - 1) || undefined}
					>
						<path d={rail.sleepers} className="rail-sleepers" />
						<polyline points={rail.left} className="rail-line" />
						<polyline points={rail.right} className="rail-line" />
					</g>
				))}
			</svg>
			{STATION_X.map((x, station) => (
				<div
					key={x}
					className="station"
					data-set={track === station || undefined}
					style={{
						left: `calc(var(--px) * ${x})`,
						top: `calc(var(--px) * ${STATION_Y})`,
					}}
				>
					<Art art="station" className="station-art" />
					{choices[station] && (
						<button
							type="button"
							className="station-sign"
							disabled={!playing || ride !== "waiting" || journeyDone}
							aria-label={`පාර ${shown(choices[station] ?? "")}`}
							onClick={() => pick(station)}
						>
							<RomanSign text={shown(choices[station] ?? "")} />
						</button>
					)}
					{ride === "arrived" && track === station && (
						<span className="station-friends" aria-hidden="true">
							🐰🐻🐼
						</span>
					)}
				</div>
			))}
			<button
				type="button"
				className="lever"
				data-track={track ?? undefined}
				disabled={!playing || ride !== "waiting" || journeyDone}
				aria-label="ලීවරය"
				onClick={pull}
			>
				<Art art="leverBase" className="lever-base" />
				<span
					className="lever-handle"
					style={
						{
							"--tilt": `${track === null ? 0 : (track - 1) * 35}deg`,
						} as CSSProperties
					}
				>
					<Art art="leverHandle" className="lever-handle-art" />
				</span>
			</button>
			<span
				className="toy-train"
				data-ride={ride}
				data-tangled={outcome === "wrong" || undefined}
				style={{
					left: `calc(var(--px) * ${trainAt[0]})`,
					top: `calc(var(--px) * ${trainAt[1]})`,
				}}
				aria-hidden="true"
			>
				<Art art="smoke" className="train-smoke" />
				<Art art="carriage" className="train-carriage" />
				<Art art="engine" className="train-engine" />
			</span>
			{journeyDone ? (
				<button
					type="button"
					className="game-action railway-go"
					disabled={busy || !playing}
					onClick={() => {
						trainSounds.play("pop");
						onSubmit(matchResponse(task, chosen, 0));
					}}
				>
					🚩 ගමන ඉවරයි!
				</button>
			) : (
				<button
					type="button"
					className="game-action railway-go"
					disabled={!playing || track === null || ride !== "waiting"}
					onClick={go}
				>
					🚂 යමු!
				</button>
			)}
		</div>
	);
}

/**
 * The journey's fallbacks (a sum or a passenger count, when the railway has no fresh journey):
 * the help game's board, played on its own with a send button.
 */
export function RailwayBoard({
	task,
	outcome,
	busy,
	evidence,
	onSubmit,
}: {
	task: TrainTask;
	outcome: MissionOutcome;
	busy: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onSubmit(response: ConstructedResponse): void;
}) {
	const [response, setResponse] = useState<ConstructedResponse | null>(null);
	const Board = task.kind === "count" ? PassengerTrain : SignMachine;
	return (
		<div className="railway-board" data-outcome={outcome}>
			<Board task={task} evidence={evidence} onResponse={setResponse} />
			<button
				type="button"
				className="game-action railway-go"
				disabled={busy || outcome !== "playing" || response === null}
				onClick={() => {
					if (!response) return;
					trainSounds.play("pop");
					onSubmit(response);
				}}
			>
				🚩 බලමු!
			</button>
		</div>
	);
}
