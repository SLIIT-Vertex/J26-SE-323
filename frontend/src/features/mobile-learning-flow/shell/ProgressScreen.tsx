// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import { useState } from "react";
import { AppIcon, Mascot } from "./common";

export const progressSubjects = [
	{
		id: "math",
		title: "ගණිතය",
		percent: 72,
		tone: "math",
		symbol: "123",
		skills: [
			{ title: "බාග", percent: 82 },
			{ title: "එකතු කිරීම", percent: 76 },
			{ title: "හැඩතල", percent: 58 },
		],
	},
	{
		id: "sinhala",
		title: "සිංහල",
		percent: 61,
		tone: "sinhala",
		symbol: "අ",
		skills: [
			{ title: "කියවීම", percent: 70 },
			{ title: "වචන", percent: 63 },
			{ title: "ව්‍යාකරණ", percent: 48 },
		],
	},
	{
		id: "environment",
		title: "පරිසරය",
		percent: 48,
		tone: "env",
		symbol: "✿",
		skills: [
			{ title: "අප වටා ලෝකය", percent: 60 },
			{ title: "සත්ව ලෝකය", percent: 46 },
			{ title: "පරිසර ආරක්ෂාව", percent: 38 },
		],
	},
	{
		id: "english",
		title: "ඉංග්‍රීසි",
		percent: 35,
		tone: "english",
		symbol: "Aa",
		skills: [
			{ title: "Classroom words", percent: 51 },
			{ title: "Listening", percent: 34 },
			{ title: "Simple sentences", percent: 22 },
		],
	},
] as const;

export function ProgressScreen({ onLearn }: { onLearn(): void }) {
	const [openSubject, setOpenSubject] = useState<string | null>(null);
	return (
		<section className="tab-screen progress-screen">
			<header className="ui-title">
				<h1>ප්‍රගතිය</h1>
			</header>

			<article className="ui-hero">
				<div>
					<p className="ui-big">68%</p>
					<h2>ඔබ හොඳින් ඉදිරියට යනවා!</h2>
				</div>
				<Mascot pose="thumbs-up" />
			</article>
			<div className="ui-list">
				{progressSubjects.map((subject) => {
					const open = openSubject === subject.id;
					return (
						<article
							className={`ui-card ui-progress ui-tone--${subject.tone}`}
							key={subject.id}
						>
							<button
								type="button"
								aria-expanded={open}
								onClick={() => setOpenSubject(open ? null : subject.id)}
							>
								<span className="ui-icon">{subject.symbol}</span>
								<span>
									<strong>{subject.title}</strong>
									<i className="ui-bar">
										<b style={{ width: `${subject.percent}%` }} />
									</i>
								</span>
								<strong>{subject.percent}%</strong>
							</button>
							{open && (
								<div className="ui-skills">
									{subject.skills.map((skill) => (
										<p key={skill.title}>
											<span>{skill.title}</span>
											<strong>{skill.percent}%</strong>
										</p>
									))}
									<button
										className="secondary-action"
										type="button"
										onClick={onLearn}
									>
										මෙම විෂය පුහුණු වන්න <AppIcon name="arrow" size={17} />
									</button>
								</div>
							)}
						</article>
					);
				})}
			</div>

		</section>
	);
}
