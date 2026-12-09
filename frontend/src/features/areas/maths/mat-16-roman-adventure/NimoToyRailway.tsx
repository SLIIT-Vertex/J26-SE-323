import { type CSSProperties, useEffect, useMemo } from "react";
import { GameStoryCard } from "../../../mobile-learning-flow/landscape/GameStoryCard";
import { LandscapeGameStage } from "../../../mobile-learning-flow/landscape/LandscapeGameStage";
import {
	type TrainingBoardProps,
	TrainingRoom,
} from "../../../mobile-learning-flow/landscape/TrainingRoom";
import {
	type TripArt,
	TripFinale,
	TripScene,
} from "../../../mobile-learning-flow/landscape/TripScene";
import { useHardFirstEpisode } from "../../../mobile-learning-flow/landscape/useHardFirstEpisode";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import type { AreaGameProps } from "../../registry";
import { PassengerTrain } from "./PassengerTrain";
import { RailwayBoard, RailwayJourney } from "./RailwayJourney";
import { SignMachine } from "./SignMachine";
import { trainArtReady, trainArtUrl } from "./trainArt";
import {
	MATCH_SKILL_ID,
	missionOrder,
	ROMAN_AREA_ID,
	readTask,
	type TrainPlace,
	trainTrainingPlace,
} from "./trainRules";
import { trainSounds } from "./trainSounds";
import "./toy-railway.css";

/** The interaction-summary fields the Roman numerals flow accepts. */
const DIRECTION_SUMMARY_FIELDS = [
	"move_count",
	"correction_count",
	"first_action_ms",
	"active_time_ms",
	"attempt_count",
] as const;

const RAILWAY = trainArtReady("bgRailway")
	? trainArtUrl("bgRailway")
	: undefined;

const PLACES: Record<
	TrainPlace,
	{ title: string; backdrop: string | undefined }
> = {
	"sign-machine": { title: "අංක පුවරු හදමු!", backdrop: RAILWAY },
	"passenger-train": { title: "බෝගි ගණන් කරමු!", backdrop: RAILWAY },
};

/** The trip: one piece per mission fills the little scene, then the finale. */
const TRIP: TripArt = {
	backdrop: trainArtUrl("bgRailway"),
	pieces: [
		trainArtUrl("engine"),
		trainArtUrl("carriage"),
		trainArtUrl("carriage"),
	],
	finaleTitle: "දුම්රිය ගමන ඉවරයි!",
	finaleLines: [
		"එන්ජිමට මැදිරි දෙකම එකතු වුණා! චූ චූ!",
		"නියමයි! අද ඔයා ගොඩක් දේවල් ඉගෙන ගත්තා.",
	],
};

/**
 * Nimo's Toy Railway (Roman numerals 1–20). Nimo drives a toy train from station to station; each
 * station's sign is a Roman numeral, and the child sets the points for the station number Nimo
 * names. A muddle sends him to the sign machine (numbers and sums) or to count passengers boarding
 * the train, where the server picks each help round; then a fresh journey.
 */
export function NimoToyRailway({
	api,
	learnerId,
	condition,
	onBack,
	onFailure,
}: AreaGameProps) {
	const episode = useHardFirstEpisode({
		api,
		learnerId,
		condition,
		onFailure,
		areaId: ROMAN_AREA_ID,
		skillId: MATCH_SKILL_ID,
		summaryFields: DIRECTION_SUMMARY_FIELDS,
		onMissionResult: (correct) => {
			if (correct) {
				trainSounds.play("pop", { delay: 0.4 });
				trainSounds.play("jingle-train", { steady: true, delay: 0.8 });
			} else {
				trainSounds.play("puzzled");
			}
		},
		onNextHelpRound: (previousCorrect) =>
			trainSounds.play(previousCorrect === false ? "hmm" : "sparkle", {
				volume: 0.7,
			}),
	});
	const { phase, manifest, support, busy, evidence } = episode;
	const task = useMemo(
		() => readTask(manifest?.game as Record<string, unknown> | undefined),
		[manifest],
	);

	useEffect(() => trainSounds.preload(), []);

	useEffect(() => {
		if (phase === "to-training")
			trainSounds.play("jingle-train", { steady: true });
		if (phase === "return") trainSounds.play("jingle-return", { steady: true });
		if (phase === "victory" || phase === "finale")
			trainSounds.play("jingle-victory", { steady: true });
		if (phase === "rest") trainSounds.play("jingle-rest", { steady: true });
	}, [phase]);

	const tap = () => trainSounds.play("tap");
	const tripScene = <TripScene trip={episode.trip} art={TRIP} />;
	const newRound = () => void episode.startMission(missionOrder());
	const round =
		support?.game_manifest.schema_version === "support-round-v1"
			? support.game_manifest
			: null;
	const helpGame = (round?.activity ?? round?.worked_example)?.game as
		| Record<string, unknown>
		| undefined;
	const place = trainTrainingPlace(readTask(helpGame));

	return (
		<LandscapeGameStage label="නිමෝගේ පුංචි දුම්රිය" onBack={onBack}>
			<section
				className="toy-railway"
				data-railway-phase={phase}
				data-episode-id={episode.episodeId ?? undefined}
				style={
					RAILWAY
						? ({ "--railway-bg": `url("${RAILWAY}")` } as CSSProperties)
						: undefined
				}
			>
				{phase === "mission" &&
					manifest &&
					(task.kind === "match" ? (
						<RailwayJourney
							key={manifest.revision_id}
							task={task}
							prompt={manifest.prompt_si}
							returning={manifest.measurement_role === "unsupported_after"}
							outcome={episode.outcome}
							busy={busy}
							evidence={evidence}
							onSubmit={(response) => void episode.submitMission(response)}
						/>
					) : (
						<RailwayBoard
							key={manifest.revision_id}
							task={task}
							outcome={episode.outcome}
							busy={busy}
							evidence={evidence}
							onSubmit={(response) => void episode.submitMission(response)}
						/>
					))}
				{phase === "training" && support && (
					<TrainingRoom
						key={support.revision_id}
						support={support}
						busy={busy}
						place={place}
						title={PLACES[place].title}
						backdrop={PLACES[place].backdrop}
						checkLabel="බලමු!"
						onCheckPress={tap}
						renderBoard={(props) => (
							<TrainTrainingBoard {...props} evidence={evidence} />
						)}
						onAnswer={(response, activity) =>
							void episode.answerTraining(response, activity)
						}
						onViewComplete={() => void episode.finishDemonstration()}
					/>
				)}
				{phase === "story" && (
					<GameStoryCard
						scene={tripScene}
						title="නිමෝගේ පුංචි දුම්රිය"
						image={trainArtUrl("nimoIdle")}
						lines={[
							"අද ගමේ සෙල්ලම් දුම්රිය දුවන දවස! නැවතුම්වල අංක ලියලා තියෙන්නේ I, V, X වලින්.",
							"අංක පුවරු බලලා හරි නැවතුමට යමු!",
						]}
						action="දුම්රිය පදිමු!"
						busy={busy}
						onPress={tap}
						onAction={newRound}
					/>
				)}
				{phase === "to-training" && (
					<GameStoryCard
						title="පොඩි නැවතීමක්"
						image={trainArtUrl("nimoThink")}
						lines={["දුම්රිය පාර ටිකක් පැටලුණා.", "I, V, X එක්ක සෙල්ලම් කරමු!"]}
						action="යමු!"
						onPress={tap}
						onAction={episode.goTraining}
					/>
				)}
				{phase === "return" && (
					<GameStoryCard
						title="දැන් ලෑස්තියි!"
						image={trainArtUrl("nimoCheer")}
						lines={["අලුත් ගමනකට ලෑස්තියි."]}
						action="දුම්රියට යමු"
						onPress={tap}
						onAction={episode.flyBack}
					/>
				)}
				{phase === "withdrawing" && (
					<GameStoryCard
						title="දුම්රියට යනවා…"
						image={trainArtUrl("nimoIdle")}
						lines={[]}
						busy
					/>
				)}
				{phase === "victory" && (
					<GameStoryCard
						scene={tripScene}
						title="ගමන සාර්ථකයි!"
						image={trainArtUrl("nimoCheer")}
						lines={["චූ චූ! යාළුවෝ හැමෝම සතුටින්! 🚂"]}
						action="තව ගමනක්"
						busy={busy}
						onPress={tap}
						onAction={newRound}
					/>
				)}
				{phase === "finale" && (
					<TripFinale
						trip={episode.trip}
						art={TRIP}
						onPress={tap}
						onDone={onBack}
					/>
				)}
				{phase === "rest" && (
					<GameStoryCard
						scene={tripScene}
						title="හොඳ උත්සාහයක්!"
						image={trainArtUrl("nimoIdle")}
						lines={["අද නිමෝ ගොඩක් ඉගෙන ගත්තා.", "ආයෙත් දුම්රිය පදිමු!"]}
						action="ආයෙත් යමු"
						busy={busy}
						onPress={tap}
						onAction={newRound}
					/>
				)}
			</section>
		</LandscapeGameStage>
	);
}

/** Numbers and sums at the sign machine; counting passengers at the passenger train. */
export function TrainTrainingBoard({
	activity,
	demo,
	hint,
	onResponse,
	evidence,
}: TrainingBoardProps & { evidence: ReturnType<typeof useMoveEvidence> }) {
	const task = useMemo(
		() => readTask(activity.game as Record<string, unknown>),
		[activity.game],
	);
	const Board =
		trainTrainingPlace(task) === "sign-machine" ? SignMachine : PassengerTrain;
	return (
		<Board
			task={task}
			demo={demo}
			hint={hint}
			evidence={evidence}
			onResponse={onResponse}
		/>
	);
}
