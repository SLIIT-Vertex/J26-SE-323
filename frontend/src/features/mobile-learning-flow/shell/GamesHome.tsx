// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import type { DraftMissionRecord, DraftTemplateId } from "../api/generated";
import { ENGLISH_LEARNING_AREAS, learningAreaName } from "../learningAreas";
import { AppIcon, Mascot } from "./common";

export type SubjectCode = "MAT" | "SIN" | "ENV" | "ENG";

export type GameSubject = {
	code: SubjectCode;
	title: string;
	image: string;
	tone: "math" | "sinhala" | "env" | "english";
};

export const GAME_SUBJECTS: GameSubject[] = [
	{
		code: "MAT",
		title: "ගණිතය",
		image: "/curriculum/math.svg",
		tone: "math",
	},
	{
		code: "SIN",
		title: "සිංහල",
		image: "/curriculum/sinhala.svg",
		tone: "sinhala",
	},
	{
		code: "ENV",
		title: "පරිසර අධ්‍යයනය",
		image: "/curriculum/environmental-studies.svg",
		tone: "env",
	},
	{
		code: "ENG",
		title: "ඉංග්‍රීසි",
		image: "/curriculum/english.svg",
		tone: "english",
	},
];

export function SubjectPageHeader({
	subject,
	onBack,
}: {
	subject: GameSubject;
	onBack(): void;
}) {
	return (
		<header className={`ui-subject-header ui-tone--${subject.tone}`} lang="si">
			<button
				className="ui-round-button"
				type="button"
				aria-label="ආපසු"
				onClick={onBack}
			>
				<AppIcon name="back" size={21} />
			</button>
			<h1>{subject.title}</h1>
			<img src={subject.image} alt="" aria-hidden="true" />
		</header>
	);
}

// Sinhala areas with a dedicated durable game. They are playable without the researcher-only
// draft-mission catalogue, the way the English games are.
export const DEDICATED_SINHALA_AREAS = {
	"G5-AREA-SIN-01": "pillam_journey",
	"G5-AREA-SIN-02": "punctuation_journey",
	"G5-AREA-SIN-03": "riddle_journey",
} as const satisfies Record<string, DraftTemplateId>;

export function missionsForSubject(
	subject: SubjectCode,
	missions: DraftMissionRecord[],
) {
	const listed = missions.filter((mission) =>
		mission.area_id.includes(`-${subject}-`),
	);
	const dedicated: DraftMissionRecord[] =
		subject === "SIN"
			? Object.entries(DEDICATED_SINHALA_AREAS)
					.filter(
						([areaId]) => !listed.some((mission) => mission.area_id === areaId),
					)
					.map(([areaId, templateId]) => ({
						area_id: areaId,
						cited_node_id: "",
						template_id: templateId,
						outcome_slots: [],
						draft_item_slots: [],
						held_slots: [],
					}))
			: [];
	return [...listed, ...dedicated].sort((left, right) =>
		left.area_id.localeCompare(right.area_id),
	);
}

export function GamesHome({
	missions = [],
	catalogStatus = "idle",
	onChoose,
	openSubject = null,
	onOpenSubject,
}: {
	missions?: DraftMissionRecord[];
	catalogStatus?: "idle" | "loading" | "ready" | "error";
	onChoose?(areaId: string): void;
	openSubject?: SubjectCode | null;
	onOpenSubject?(subject: SubjectCode | null): void;
}) {
	const subject = GAME_SUBJECTS.find((item) => item.code === openSubject);
	const subjectMissions = subject
		? missionsForSubject(subject.code, missions)
		: [];
	const englishAreas = subject?.code === "ENG" ? ENGLISH_LEARNING_AREAS : [];
	return (
		<section className="tab-screen games-screen">
			{subject ? (
				<section className="ui-areas" data-subject-areas={subject.code}>
					<SubjectPageHeader
						subject={subject}
						onBack={() => onOpenSubject?.(null)}
					/>
					{subjectMissions.length > 0 ? (
						<ul>
							{subjectMissions.map((mission) => (
								<li key={mission.area_id}>
									<button
										className="ui-row ui-area"
										data-area-id={mission.area_id}
										onClick={() => onChoose?.(mission.area_id)}
									>
										<strong>{learningAreaName(mission.area_id)}</strong>
										<b aria-hidden="true">›</b>
									</button>
								</li>
							))}
						</ul>
					) : englishAreas.length > 0 ? (
						<ul>
							{englishAreas.map((area) => (
								<li key={area.areaId}>
									<button
										className="ui-row ui-area"
										data-area-id={area.areaId}
										type="button"
										onClick={() => onChoose?.(area.areaId)}
									>
										<strong>{area.title}</strong>
										<b aria-hidden="true">›</b>
									</button>
								</li>
							))}
						</ul>
					) : (
						<p className="quiet">මෙම විෂය සඳහා ඉගෙනුම් ක්ෂේත්‍ර තවම නොමැත.</p>
					)}
				</section>
			) : (
				<>
					<header className="ui-title ui-title--mascot">
						<h1>ක්‍රීඩා කරමින් ඉගෙන ගමු!</h1>
						<Mascot pose="cheer" />
					</header>
					<div className="ui-subjects">
						{GAME_SUBJECTS.map((item) => {
							const count =
								item.code === "ENG"
									? ENGLISH_LEARNING_AREAS.length
									: missionsForSubject(item.code, missions).length;
							return (
								<button
									className={`ui-subject ui-tone--${item.tone}`}
									data-subject={item.code}
									key={item.code}
									onClick={() => onOpenSubject?.(item.code)}
								>
									<img src={item.image} alt="" aria-hidden="true" />
									<strong>{item.title}</strong>
									{count > 0 && <small>පාඩම් {count}</small>}
								</button>
							);
						})}
					</div>
					{catalogStatus === "error" && (
						<p role="status">
							සිංහල සහ පරිසර අධ්‍යයන මෙහෙයුම් ලබා ගත නොහැක. API සේවාව ක්‍රියාත්මක නොවේ.
						</p>
					)}
				</>
			)}
		</section>
	);
}
