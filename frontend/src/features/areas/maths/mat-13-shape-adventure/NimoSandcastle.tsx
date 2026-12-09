import { type CSSProperties, useEffect, useMemo, useRef } from "react";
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
import { PaperFolding } from "./PaperFolding";
import { SandCastle } from "./SandCastle";
import { SandMoulds } from "./SandMoulds";
import { sandArtReady, sandArtUrl } from "./shapeArt";
import {
	missionOrder,
	NET_SKILL_ID,
	readTask,
	SAND_AREA_ID,
	type SandPlace,
	sandTrainingPlace,
} from "./shapeRules";
import { sandSounds } from "./shapeSounds";
import "./sandcastle.css";

/** The interaction-summary fields the Shapes flow accepts. */
const SHAPE_SUMMARY_FIELDS = [
	"move_count",
	"correction_count",
	"first_action_ms",
	"active_time_ms",
	"attempt_count",
] as const;

const BEACH = sandArtReady("bgBeach") ? sandArtUrl("bgBeach") : undefined;

const PLACES: Record<
	SandPlace,
	{ title: string; backdrop: string | undefined }
> = {
	"paper-folding": { title: "කඩදාසි නමලා හැඩ හදමු!", backdrop: BEACH },
	"sand-moulds": { title: "වැලි අච්චුවලින් හැඩ හදමු!", backdrop: BEACH },
};

/** The trip: one piece per mission fills the little scene, then the finale. */
const TRIP: TripArt = {
	backdrop: sandArtUrl("bgBeach"),
	pieces: [
		sandArtUrl("sandCube"),
		sandArtUrl("sandCylinder"),
		sandArtUrl("sandPyramid"),
	],
	finaleTitle: "වැලි මාලිගාව ලෑස්තියි!",
	finaleLines: [
		"ඝනකය, සිලින්ඩරය, පිරමිඩය එකතු වුණා!",
		"නියමයි! අද ඔයා ගොඩක් දේවල් ඉගෙන ගත්තා.",
	],
};

/**
 * Nimo's Sandcastle (Shapes and solids). At the beach Nimo and Kiki the crab build a sandcastle:
 * the right pieces in the right places, everything straight and level, and Kiki's shape sign
 * filled in. A muddled castle sends them to the paper-folding table or the sand moulds, where the
 * server picks each help round; then a fresh castle of the same kind. Each new castle picks its
 * kind at random.
 */
export function NimoSandcastle({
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
		areaId: SAND_AREA_ID,
		skillId: NET_SKILL_ID,
		summaryFields: SHAPE_SUMMARY_FIELDS,
		onMissionResult: (correct) => {
			if (correct) {
				sandSounds.play("pop", { delay: 0.4 });
				sandSounds.play("jingle-castle", { steady: true, delay: 0.8 });
			} else {
				sandSounds.play("puzzled");
			}
		},
		onNextHelpRound: (previousCorrect) =>
			sandSounds.play(previousCorrect === false ? "hmm" : "sparkle", {
				volume: 0.7,
			}),
	});
	const { phase, manifest, support, busy, evidence } = episode;
	const lastCastle = useRef<string | null>(null);
	const task = useMemo(
		() => readTask(manifest?.game as Record<string, unknown> | undefined),
		[manifest],
	);

	useEffect(() => sandSounds.preload(), []);

	useEffect(() => {
		if (phase === "to-training")
			sandSounds.play("jingle-train", { steady: true });
		if (phase === "return") sandSounds.play("jingle-return", { steady: true });
		if (phase === "victory" || phase === "finale")
			sandSounds.play("jingle-victory", { steady: true });
		if (phase === "rest") sandSounds.play("jingle-rest", { steady: true });
	}, [phase]);

	const tap = () => sandSounds.play("tap");
	const tripScene = <TripScene trip={episode.trip} art={TRIP} />;
	const newCastle = () => {
		const skills = missionOrder(lastCastle.current);
		lastCastle.current = skills[0] ?? null;
		void episode.startMission(skills);
	};
	const round =
		support?.game_manifest.schema_version === "support-round-v1"
			? support.game_manifest
			: null;
	const helpGame = (round?.activity ?? round?.worked_example)?.game as
		| Record<string, unknown>
		| undefined;
	const place = sandTrainingPlace(readTask(helpGame));

	return (
		<LandscapeGameStage label="නිමෝගේ වැලි මාලිගාව" onBack={onBack}>
			<section
				className="sand-day"
				data-sand-phase={phase}
				data-episode-id={episode.episodeId ?? undefined}
				style={
					BEACH
						? ({ "--sand-bg": `url("${BEACH}")` } as CSSProperties)
						: undefined
				}
			>
				{phase === "mission" && manifest && (
					<SandCastle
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
							<SandTrainingBoard {...props} evidence={evidence} />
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
						title="නිමෝගේ වැලි මාලිගාව"
						image={sandArtUrl("nimoIdle")}
						lines={[
							"අද නිමෝ මුහුදු වෙරළට ඇවිත්! කකුළු යාළුවා කිකීත් එක්ක.",
							"අද අපි වැලි මාලිගාවක් හදමු! කිකීත් අපිට උදව් කරනවා!",
						]}
						action="මාලිගාව හදමු!"
						busy={busy}
						onPress={tap}
						onAction={newCastle}
					/>
				)}
				{phase === "to-training" && (
					<GameStoryCard
						title="පොඩි නැවතීමක්"
						image={sandArtUrl("nimoThink")}
						lines={["හැඩ ටිකක් පැටලුණා.", "කිකී එක්ක හැඩ එක්ක සෙල්ලම් කරමු!"]}
						action="යමු!"
						onPress={tap}
						onAction={episode.goTraining}
					/>
				)}
				{phase === "return" && (
					<GameStoryCard
						title="දැන් ලෑස්තියි!"
						image={sandArtUrl("nimoCheer")}
						lines={["අලුත් මාලිගාවක් හදන්න ලෑස්තියි."]}
						action="මාලිගාවට යමු"
						onPress={tap}
						onAction={episode.flyBack}
					/>
				)}
				{phase === "withdrawing" && (
					<GameStoryCard
						title="මාලිගාවට යනවා…"
						image={sandArtUrl("nimoIdle")}
						lines={[]}
						busy
					/>
				)}
				{phase === "victory" && (
					<GameStoryCard
						scene={tripScene}
						title="මාලිගාව ලෑස්තියි!"
						image={sandArtUrl("nimoCheer")}
						lines={["කොඩිය උඩින්ම! කිකී නටනවා! 🦀"]}
						action="ඊළඟ මාලිගාව"
						busy={busy}
						onPress={tap}
						onAction={newCastle}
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
						image={sandArtUrl("nimoIdle")}
						lines={["අද නිමෝ ගොඩක් ඉගෙන ගත්තා.", "ආයෙත් මාලිගාවක් හදමු!"]}
						action="ආයෙත් යමු"
						busy={busy}
						onPress={tap}
						onAction={newCastle}
					/>
				)}
			</section>
		</LandscapeGameStage>
	);
}

/** Nets at the paper-folding table; counting and straight-and-level at the sand moulds. */
export function SandTrainingBoard({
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
		sandTrainingPlace(task) === "paper-folding" ? PaperFolding : SandMoulds;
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
