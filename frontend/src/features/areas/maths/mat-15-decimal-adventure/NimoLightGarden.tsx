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
import { FireflyLantern } from "./FireflyLantern";
import { LanternWheel } from "./LanternWheel";
import { LightPath } from "./LightPath";
import { lightArtReady, lightArtUrl } from "./lightArt";
import {
	LIGHT_AREA_ID,
	type LightPlace,
	lightTrainingPlace,
	missionOrder,
	readTask,
	TO_DECIMAL_SKILL_ID,
} from "./lightRules";
import { lightSounds } from "./lightSounds";
import "./light-garden.css";

/** The interaction-summary fields the Decimals flow accepts. */
const DIRECTION_SUMMARY_FIELDS = [
	"move_count",
	"correction_count",
	"first_action_ms",
	"active_time_ms",
	"attempt_count",
] as const;

const GARDEN = lightArtReady("bgGarden") ? lightArtUrl("bgGarden") : undefined;

const PLACES: Record<
	LightPlace,
	{ title: string; backdrop: string | undefined }
> = {
	"lantern-wheel": { title: "පහන් රෝදේ එළිය කරමු!", backdrop: GARDEN },
	"firefly-lantern": { title: "පුංචි එළි කොටු පුරවමු!", backdrop: GARDEN },
};

/** The trip: one piece per mission fills the little scene, then the finale. */
const TRIP: TripArt = {
	backdrop: lightArtUrl("bgGarden"),
	pieces: [
		lightArtUrl("firefly"),
		lightArtUrl("stoneLit"),
		lightArtUrl("boxLit"),
	],
	finaleTitle: "ආලෝක උයන දිලිසෙනවා!",
	finaleLines: [
		"කණාමැදිරියෝ, ගල්, පහන් ඔක්කොම පත්තු වුණා!",
		"නියමයි! අද ඔයා ගොඩක් දේවල් ඉගෙන ගත්තා.",
	],
};

/**
 * Nimo's Light Garden (tenths). At night Nimo lights up the garden: he jumps along a path of ten
 * equal stones from 0 to 1, turning fractions into decimals, decimals into fractions, and readings
 * into decimals. A muddle sends him to the lantern wheel or the firefly lantern, where the server
 * picks each help round; then a fresh path. Each new path picks its kind at random.
 */
export function NimoLightGarden({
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
		areaId: LIGHT_AREA_ID,
		skillId: TO_DECIMAL_SKILL_ID,
		summaryFields: DIRECTION_SUMMARY_FIELDS,
		onMissionResult: (correct) => {
			if (correct) {
				lightSounds.play("pop", { delay: 0.4 });
				lightSounds.play("jingle-garden", { steady: true, delay: 0.8 });
			} else {
				lightSounds.play("puzzled");
			}
		},
		onNextHelpRound: (previousCorrect) =>
			lightSounds.play(previousCorrect === false ? "hmm" : "sparkle", {
				volume: 0.7,
			}),
	});
	const { phase, manifest, support, busy, evidence } = episode;
	const task = useMemo(
		() => readTask(manifest?.game as Record<string, unknown> | undefined),
		[manifest],
	);

	useEffect(() => lightSounds.preload(), []);

	useEffect(() => {
		if (phase === "to-training")
			lightSounds.play("jingle-train", { steady: true });
		if (phase === "return") lightSounds.play("jingle-return", { steady: true });
		if (phase === "victory" || phase === "finale")
			lightSounds.play("jingle-victory", { steady: true });
		if (phase === "rest") lightSounds.play("jingle-rest", { steady: true });
	}, [phase]);

	const tap = () => lightSounds.play("tap");
	const tripScene = <TripScene trip={episode.trip} art={TRIP} />;
	const lastPath = useRef<string | null>(null);
	const newRound = () => {
		const skills = missionOrder(lastPath.current);
		lastPath.current = skills[0] ?? null;
		void episode.startMission(skills);
	};
	const round =
		support?.game_manifest.schema_version === "support-round-v1"
			? support.game_manifest
			: null;
	const helpGame = (round?.activity ?? round?.worked_example)?.game as
		| Record<string, unknown>
		| undefined;
	const place = lightTrainingPlace(readTask(helpGame));

	return (
		<LandscapeGameStage label="නිමෝගේ එළිය වත්ත" onBack={onBack}>
			<section
				className="light-garden"
				data-light-phase={phase}
				data-episode-id={episode.episodeId ?? undefined}
				style={
					GARDEN
						? ({ "--light-bg": `url("${GARDEN}")` } as CSSProperties)
						: undefined
				}
			>
				{phase === "mission" && manifest && (
					<LightPath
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
							<LightTrainingBoard {...props} evidence={evidence} />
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
						title="නිමෝගේ එළිය වත්ත"
						image={lightArtUrl("nimoIdle")}
						lines={[
							"අද හවස නිමෝ වත්තට ආවා. කණාමැදිරි යාළුවෝ ගොඩක් ඉන්නවා!",
							"ඒත් වත්තේ පහන් තවම නිවිලා. අපි පහන් පත්තු කරමුද?",
						]}
						action="පහන් පත්තු කරමු!"
						busy={busy}
						onPress={tap}
						onAction={newRound}
					/>
				)}
				{phase === "to-training" && (
					<GameStoryCard
						title="පොඩි නැවතීමක්"
						image={lightArtUrl("nimoThink")}
						lines={["පහන් ටිකක් නිවුණා.", "කොටස් දහයක් එක්ක සෙල්ලම් කරමු!"]}
						action="යමු!"
						onPress={tap}
						onAction={episode.goTraining}
					/>
				)}
				{phase === "return" && (
					<GameStoryCard
						title="දැන් ලෑස්තියි!"
						image={lightArtUrl("nimoCheer")}
						lines={["අලුත් එළි පාරකට ලෑස්තියි."]}
						action="එළි පාරට යමු"
						onPress={tap}
						onAction={episode.flyBack}
					/>
				)}
				{phase === "withdrawing" && (
					<GameStoryCard
						title="එළි පාරට යනවා…"
						image={lightArtUrl("nimoIdle")}
						lines={[]}
						busy
					/>
				)}
				{phase === "victory" && (
					<GameStoryCard
						scene={tripScene}
						title="වත්තම එළියයි!"
						image={lightArtUrl("nimoCheer")}
						lines={["කණාමැදිරියෝ නටනවා! ✨"]}
						action="තව පාරක්"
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
						image={lightArtUrl("nimoIdle")}
						lines={["අද නිමෝ ගොඩක් ඉගෙන ගත්තා.", "ආයෙත් පහන් පත්තු කරමු!"]}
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

/** Decimal and fraction words at the lantern wheel; counting tenths at the firefly lantern. */
export function LightTrainingBoard({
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
		lightTrainingPlace(task) === "lantern-wheel"
			? LanternWheel
			: FireflyLantern;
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
