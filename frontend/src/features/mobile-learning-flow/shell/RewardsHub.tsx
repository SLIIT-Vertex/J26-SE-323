// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import { AppIcon, Back, Mascot } from "./common";

export function RewardsHub({ onBack }: { onBack(): void }) {
	const achievements = [
		{
			icon: "★",
			title: "පළමු පියවර",
			earned: true,
		},
		{
			icon: <AppIcon name="fire" />,
			title: "දින 3 මාලාව",
			earned: true,
		},
		{
			icon: "½",
			title: "බාග වීරයා",
			earned: false,
		},
		{
			icon: "◇",
			title: "කුතුහලය",
			earned: false,
		},
	];
	return (
		<section className="tab-screen rewards-screen">
			<Back onClick={onBack} />
			<header className="ui-title">
				<h1>ත්‍යාග</h1>
			</header>
			<article className="ui-hero">
				<div>
					<p className="ui-label">මට්ටම 2</p>
					<h2>පුංචි ගවේෂකයා</h2>
					<div
						className="ui-bar"
						role="progressbar"
						aria-label="මට්ටමේ ප්‍රගතිය"
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={60}
					>
						<b style={{ width: "60%" }} />
					</div>
				</div>
				<Mascot pose="play" />
			</article>
			<h2 className="ui-section">ලාංඡන</h2>
			<div className="ui-badges">
				{achievements.map((achievement) => (
					<article
						className={achievement.earned ? "ui-badge" : "ui-badge is-locked"}
						key={achievement.title}
					>
						<span className="ui-icon" aria-hidden="true">
							{achievement.icon}
						</span>
						<h3>{achievement.title}</h3>
					</article>
				))}
			</div>
		</section>
	);
}
