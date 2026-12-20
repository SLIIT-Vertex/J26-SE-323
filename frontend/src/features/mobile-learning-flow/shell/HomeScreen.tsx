// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import { useState } from "react";
import { ENGLISH_LEARNING_AREAS, learningAreaName } from "../learningAreas";
import { AppIcon, type AvatarTone, LearnerAvatar, Mascot } from "./common";

export const FEATURED_GAMES = [
	...Array.from({ length: 16 }, (_, index) => {
		const areaId = `G5-AREA-MAT-${String(index + 1).padStart(2, "0")}`;
		return { areaId, title: learningAreaName(areaId), subject: "ගණිතය" };
	}),
	...ENGLISH_LEARNING_AREAS.map((area) => ({ ...area, subject: "ඉංග්‍රීසි" })),
];

export function HomeScreen({
	name,
	avatarTone,
	onProfile,
	onMission,
	onPractice,
	onMindy,
}: {
	name: string;
	avatarTone: AvatarTone;
	onProfile(): void;
	onMission(areaId: string): void;
	onPractice(): void;
	onMindy(): void;
}) {
	const [featuredGame] = useState(
		() => FEATURED_GAMES[Math.floor(Math.random() * FEATURED_GAMES.length)],
	);
	return (
		<section className="tab-screen home-screen">
			<header className="home-header">
				<button
					className="home-identity"
					type="button"
					aria-label={`${name}ගේ පැතිකඩ බලන්න`}
					onClick={onProfile}
				>
					<LearnerAvatar tone={avatarTone} />
					<span>
						<p>සුබ දවසක්!</p>
						<h1>{name}</h1>
					</span>
				</button>
			</header>

			<article className="ui-hero home-mission-card">
				<div>
					<p className="ui-label">අද මෙහෙයුම</p>
					<h2>{featuredGame.title}</h2>
				</div>
				<Mascot pose="hello" />
				<button
					className="primary-action"
					type="button"
					onClick={() => onMission(featuredGame.areaId)}
					data-area-id={featuredGame.areaId}
				>
					අභියෝගය අරඹමු
				</button>
			</article>

			<div className="ui-list">
				<button className="ui-row" type="button" onClick={onPractice}>
					<span className="ui-icon">
						<AppIcon name="document" />
					</span>
					<span>
						<strong>සතිපතා පත්‍රය</strong>
					</span>
					<b aria-hidden="true">›</b>
				</button>
				<button className="ui-row" type="button" onClick={onMindy}>
					<span className="ui-icon">
						<AppIcon name="sparkle" />
					</span>
					<span>
						<strong>Mindyගෙන් උදව්වක් ඕනෑ ද?</strong>
					</span>
					<b aria-hidden="true">›</b>
				</button>
			</div>
		</section>
	);
}
