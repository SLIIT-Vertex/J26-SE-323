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
import { FlagRun } from "./FlagRun";
import { KiteField } from "./KiteField";
import { kiteArtReady, kiteArtUrl } from "./kiteArt";
import {
	KITE_AREA_ID,
	type KitePlace,
	kiteTrainingPlace,
	missionOrder,
	readTask,
	SCENE_SKILL_ID,
} from "./kiteRules";
import { kiteSounds } from "./kiteSounds";
import { WindWheel } from "./WindWheel";
import "./kite-day.css";

/** The interaction-summary fields the Directions flow accepts. */
const DIRECTION_SUMMARY_FIELDS = [
	"move_count",
	"correction_count",
	"first_action_ms",
	"active_time_ms",
	"attempt_count",
] as const;

const PLAYGROUND = kiteArtReady("bgPlayground")
	? kiteArtUrl("bgPlayground")
	: undefined;

const PLACES: Record<
	KitePlace,
	{ title: string; backdrop: string | undefined }
> = {
	"wind-wheel": { title: "හුළං රෝදේ කරකවමු!", backdrop: PLAYGROUND },
	"flag-run": { title: "කොඩි ළඟට යමු!", backdrop: PLAYGROUND },
};

/** The trip: one piece per mission fills the little scene, then the finale. */
const TRIP: TripArt = {
	backdrop: kiteArtUrl("bgPlayground"),
	pieces: [kiteArtUrl("kite"), kiteArtUrl("kite"), kiteArtUrl("kite")],
	finaleTitle: "සරුංගල් දවස නියමයි!",
	finaleLines: ["සරුංගල් තුනම අහසේ පාවෙනවා!", "නියමයි! අද ඔයා ගොඩක් දේවල් ඉගෙන ගත්තා."],
};

/**
 * Nimo's Kite Day (directions). It is kite day at the village playground: Nimo stands in the middle
 * and sends his kite to each place in the direction he names, planting a flag there. A muddle sends
 * him to the wind wheel (diagonal directions) or to run to the flags (the four main directions),
 * where the server picks each help round; then a fresh kite round.
 */
export function NimoKiteDay({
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
		areaId: KITE_AREA_ID,
		skillId: SCENE_SKILL_ID,
		summaryFields: DIRECTION_SUMMARY_FIELDS,
		onMissionResult: (correct) => {
			if (correct) {
				kiteSounds.play("pop", { delay: 0.4 });
				kiteSounds.play("jingle-kite", { steady: true, delay: 0.8 });
			} else {
				kiteSounds.play("puzzled");
			}
		},
		onNextHelpRound: (previousCorrect) =>
			kiteSounds.play(previousCorrect === false ? "hmm" : "sparkle", {
				volume: 0.7,
			}),
	});
	const { phase, manifest, support, busy, evidence } = episode;
	const task = useMemo(
		() => readTask(manifest?.game as Record<string, unknown> | undefined),
		[manifest],
	);

	useEffect(() => kiteSounds.preload(), []);

	useEffect(() => {
		if (phase === "to-training")
			kiteSounds.play("jingle-train", { steady: true });
		if (phase === "return") kiteSounds.play("jingle-return", { steady: true });
		if (phase === "victory" || phase === "finale")
			kiteSounds.play("jingle-victory", { steady: true });
		if (phase === "rest") kiteSounds.play("jingle-rest", { steady: true });
	}, [phase]);

	const tap = () => kiteSounds.play("tap");
	const tripScene = <TripScene trip={episode.trip} art={TRIP} />;
	const newRound = () => void episode.startMission(missionOrder());
	const round =
		support?.game_manifest.schema_version === "support-round-v1"
			? support.game_manifest
			: null;
	const helpGame = (round?.activity ?? round?.worked_example)?.game as
		| Record<string, unknown>
		| undefined;
	const place = kiteTrainingPlace(readTask(helpGame));

	return (
		<LandscapeGameStage label="නිමෝගේ සරුංගල් දවස" onBack={onBack}>
			<section
				className="kite-day"
				data-kite-phase={phase}
				data-episode-id={episode.episodeId ?? undefined}
				style={
					PLAYGROUND
						? ({ "--kite-bg": `url("${PLAYGROUND}")` } as CSSProperties)
						: undefined
				}
			>
				{phase === "mission" && manifest && (
					<KiteField
						key={manifest.revision_id}
						task={task}
						prompt={manifest.prompt_si}
						returning={manifest.measurement_role === "unsupported_after"}
						outcome={episode.outcome}
						busy={busy}
						evidence={evidence}
						onSubmit={(response) => void episode.submitMission(response)}
					/>
				)}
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
							<KiteTrainingBoard {...props} evidence={evidence} />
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
						title="නිමෝගේ සරුංගල් දවස!"
						image={kiteArtUrl("nimoIdle")}
						lines={[
							"අද ගමේ පිට්ටනියේ සරුංගල් යවන දවස!",
							"පිට්ටනිය වටේ තැන් ගොඩක්. සරුංගලය හරි පැත්තට යවලා කොඩි දාමු!",
						]}
						action="සරුංගලය යවමු!"
						busy={busy}
						onPress={tap}
						onAction={newRound}
					/>
				)}
				{phase === "to-training" && (
					<GameStoryCard
						title="පොඩි නැවතීමක්"
						image={kiteArtUrl("nimoThink")}
						lines={["දිශා ටිකක් පැටලුණා.", "පිට්ටනියේ දිශා එක්ක සෙල්ලම් කරමු!"]}
						action="යමු!"
						onPress={tap}
						onAction={episode.goTraining}
					/>
				)}
				{phase === "return" && (
					<GameStoryCard
						title="දැන් ලෑස්තියි!"
						image={kiteArtUrl("nimoCheer")}
						lines={["අලුත් සරුංගල් වටයකට ලෑස්තියි."]}
						action="සරුංගලය ගමු"
						onPress={tap}
						onAction={episode.flyBack}
					/>
				)}
				{phase === "withdrawing" && (
					<GameStoryCard
						title="පිට්ටනියට යනවා…"
						image={kiteArtUrl("nimoIdle")}
						lines={[]}
						busy
					/>
				)}
				{phase === "victory" && (
					<GameStoryCard
						scene={tripScene}
						title="හැම කොඩියක්ම හරි!"
						image={kiteArtUrl("nimoCheer")}
						lines={["සරුංගලය අහසේ නටනවා! 🪁"]}
						action="තව වටයක්"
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
						image={kiteArtUrl("nimoIdle")}
						lines={["අද නිමෝ ගොඩක් ඉගෙන ගත්තා.", "ආයෙත් සරුංගල් යවමු!"]}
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

/** Diagonal directions at the wind wheel; the four main ones running to the flags. */
export function KiteTrainingBoard({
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
	const Board = kiteTrainingPlace(task) === "wind-wheel" ? WindWheel : FlagRun;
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
