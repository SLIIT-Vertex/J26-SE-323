// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import { useRef, useState } from "react";
import {
	AppIcon,
	type AvatarTone,
	BrandMark,
	LearnerAvatar,
	Mascot,
} from "./common";

export function Splash({ onContinue }: { onContinue(): void }) {
	return (
		<section className="center-screen splash-screen">
			<BrandMark variant="primary" className="brand-mark--hero" />
			<Mascot pose="wave" />
			<h1>ඉගෙන ගමු. ක්‍රීඩා කරමු. දියුණු වෙමු.</h1>
			<button className="primary-action" onClick={onContinue}>
				මගේ පැතිකඩට යන්න
			</button>
		</section>
	);
}

export const onboardingSlides = [
	{
		title: "කුඩා පියවර, ලොකු දියුණුව",
		body: "ඔබගේ වේගයට ගැළපෙන කෙටි පාඩම් සහ සරල පැහැදිලි කිරීම්.",
		pose: "point" as const,
	},
	{
		title: "සෙල්ලම් කරන අතරතුර ඉගෙන ගන්න",
		body: "අභියෝග සම්පූර්ණ කර XP, කාසි සහ නව ලාංඡන දිනා ගන්න.",
		pose: "cheer" as const,
	},
	{
		title: "Mindy හැම පියවරකම ඔබ සමඟයි",
		body: "පිළිතුර නොදී, ඔබටම සොයා ගන්නට උපකාරී වන කුඩා ඉඟි.",
		pose: "think" as const,
	},
];

export function Onboarding({
	onBack,
	onContinue,
}: {
	onBack(): void;
	onContinue(): void;
}) {
	const [index, setIndex] = useState(0);
	const pointerStart = useRef<number | null>(null);
	const slide = onboardingSlides[index];
	const moveSlide = (direction: -1 | 1) => {
		setIndex((current) =>
			Math.max(0, Math.min(onboardingSlides.length - 1, current + direction)),
		);
	};
	return (
		// Swiping is a touch shortcut; the page dots and the next button give keyboard and
		// screen-reader users the same navigation.
		<section
			className="onboarding-screen"
			aria-roledescription="carousel"
			aria-label="MindBridge හඳුන්වාදීම"
			onPointerDown={(event) => {
				pointerStart.current = event.clientX;
			}}
			onPointerUp={(event) => {
				if (pointerStart.current === null) return;
				const distance = event.clientX - pointerStart.current;
				pointerStart.current = null;
				if (Math.abs(distance) > 48) moveSlide(distance > 0 ? -1 : 1);
			}}
			onPointerCancel={() => {
				pointerStart.current = null;
			}}
		>
			<header className="onboarding-brand">
				<button
					type="button"
					className="setup-back"
					aria-label="ආරම්භක පිටුවට ආපසු"
					onClick={onBack}
				>
					<AppIcon name="back" size={19} />
				</button>
				<button type="button" className="text-action" onClick={onContinue}>
					මඟ හරින්න
				</button>
			</header>
			<Mascot pose={slide.pose} className="onboarding-mascot" />
			<div className="onboarding-copy" aria-live="polite">
				<h1>{slide.title}</h1>
				<p>{slide.body}</p>
			</div>
			<nav
				className="pager"
				aria-label={`${index + 1} / ${onboardingSlides.length}`}
			>
				{onboardingSlides.map((item, itemIndex) => (
					<button
						key={item.title}
						className={
							itemIndex === index ? "pager-dot pager-dot--active" : "pager-dot"
						}
						aria-label={`${itemIndex + 1} වන පිටුව`}
						onClick={() => setIndex(itemIndex)}
					/>
				))}
			</nav>
			<button
				className="primary-action"
				onClick={() =>
					index === onboardingSlides.length - 1 ? onContinue() : moveSlide(1)
				}
			>
				{index === onboardingSlides.length - 1 ? "ආරම්භ කරමු" : "ඊළඟට"}
			</button>
		</section>
	);
}

export function ProfileSetup({
	name,
	onNameChange,
	avatarTone,
	onAvatarToneChange,
	onBack,
	onContinue,
}: {
	name: string;
	onNameChange(value: string): void;
	avatarTone: AvatarTone;
	onAvatarToneChange(value: AvatarTone): void;
	onBack(): void;
	onContinue(): void | Promise<void>;
}) {
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const tones: AvatarTone[] = ["violet", "sky", "teal", "orange"];
	const toneLabels: Record<AvatarTone, string> = {
		violet: "දම්",
		sky: "නිල්",
		teal: "කොළ",
		orange: "තැඹිලි",
	};
	return (
		<section className="setup-screen profile-setup">
			<button
				type="button"
				className="setup-back"
				aria-label="පෙර පිටුවට"
				onClick={onBack}
			>
				<AppIcon name="back" size={19} />
			</button>
			<h1>ඔබව හඳුනා ගනිමු</h1>
			<p className="quiet">5 ශ්‍රේණිය · සිංහල</p>
			<div className="avatar-picker">
				<LearnerAvatar tone={avatarTone} />
			</div>
			<fieldset className="setup-avatar-tones">
				<legend>ඔබ කැමති වර්ණය</legend>
				<div>
					{tones.map((tone) => (
						<button
							className={`avatar-tone avatar-tone--${tone}`}
							type="button"
							key={tone}
							aria-label={`${toneLabels[tone]} වර්ණය`}
							aria-pressed={avatarTone === tone}
							onClick={() => onAvatarToneChange(tone)}
						>
							{avatarTone === tone && <span>✓</span>}
						</button>
					))}
				</div>
			</fieldset>
			<label className="field-card">
				<span>
					ඔබේ නම
				</span>
				<input
					value={name}
					maxLength={24}
					onChange={(event) => onNameChange(event.target.value)}
					placeholder="උදා: කවිඳු"
				/>
			</label>
			{error && <p role="alert">{error}</p>}
			<button
				className="primary-action setup-continue"
				disabled={saving || !name.trim()}
				onClick={async () => {
					if (saving) return;
					setSaving(true);
					setError(null);
					try {
						await onContinue();
					} catch {
						setError("නම සුරැකීමට නොහැකි විය. නැවත උත්සාහ කරන්න.");
					} finally {
						setSaving(false);
					}
				}}
			>
				මගේ ගමන අරඹන්න
			</button>
		</section>
	);
}
