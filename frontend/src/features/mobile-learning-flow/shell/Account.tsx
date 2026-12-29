// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

import { useState } from "react";
import { AppIcon, type AvatarTone, LearnerAvatar } from "./common";

export function Account({
	name,
	onNameChange,
	avatarTone,
	onAvatarToneChange,
	onBack,
	onRewards,
	onSettings,
	onOnboarding,
	onSwitchChild,
	onSignOut,
}: {
	name: string;
	onNameChange(value: string): void;
	avatarTone: AvatarTone;
	onAvatarToneChange(value: AvatarTone): void;
	onBack(): void;
	onRewards(): void;
	onSettings(): void;
	onOnboarding(): void;
	/** Only when the family is signed in. */
	onSwitchChild?(): void;
	onSignOut?(): void;
}) {
	const [editing, setEditing] = useState(false);
	const [draftName, setDraftName] = useState(name);
	const [draftTone, setDraftTone] = useState<AvatarTone>(avatarTone);
	const avatarChoices: Array<{ tone: AvatarTone; label: string }> = [
		{ tone: "pink", label: "ළා තැඹිලි" },
		{ tone: "rose", label: "කොළ" },
		{ tone: "white", label: "සුදු" },
	];
	const openEditor = () => {
		setDraftName(name);
		setDraftTone(avatarTone);
		setEditing(true);
	};
	return (
		<section className="tab-screen account-screen">
			<header className="ui-title">
				<button
					className="ui-round-button"
					type="button"
					aria-label="මුල් පිටුවට ආපසු"
					onClick={onBack}
				>
					<AppIcon name="back" size={21} />
				</button>
				<h1>මගේ පැතිකඩ</h1>
			</header>
			<div className="ui-profile">
				<LearnerAvatar tone={avatarTone} />
				<h2>{name}</h2>
				<p>පුංචි ගවේෂකයා · 5 ශ්‍රේණිය</p>
				<button className="text-action" type="button" onClick={openEditor}>
					වෙනස් කරන්න
				</button>
			</div>

			{editing && (
				<section
					className="profile-edit-panel"
					aria-labelledby="profile-edit-title"
				>
					<div className="profile-edit-heading">
						<div>
							<h2 id="profile-edit-title">ඔබේ පැතිකඩ වෙනස් කරන්න</h2>
						</div>
						<button
							type="button"
							aria-label="සංස්කරණය වසන්න"
							onClick={() => setEditing(false)}
						>
							×
						</button>
					</div>
					<label className="field-card">
						<span>ඔබේ නම</span>
						<input
							value={draftName}
							maxLength={24}
							onChange={(event) => setDraftName(event.target.value)}
						/>
					</label>
					<fieldset className="avatar-tone-field">
						<legend>අවතාර වර්ණය</legend>
						<div>
							{avatarChoices.map((choice) => (
								<button
									className={`avatar-tone avatar-tone--${choice.tone}`}
									type="button"
									key={choice.tone}
									aria-label={`${choice.label} වර්ණය`}
									aria-pressed={draftTone === choice.tone}
									onClick={() => setDraftTone(choice.tone)}
								>
									{draftTone === choice.tone && <span>✓</span>}
								</button>
							))}
						</div>
					</fieldset>
					<div className="profile-edit-actions">
						<button
							className="text-action"
							type="button"
							onClick={() => setEditing(false)}
						>
							අවලංගු කරන්න
						</button>
						<button
							className="primary-action"
							type="button"
							disabled={!draftName.trim()}
							onClick={() => {
								onNameChange(draftName.trim());
								onAvatarToneChange(draftTone);
								setEditing(false);
							}}
						>
							වෙනස්කම් සුරකින්න
						</button>
					</div>
				</section>
			)}
			<div className="ui-list">
				<button className="ui-row" type="button" onClick={onRewards}>
					<span className="ui-icon">
						<AppIcon name="trophy" size={21} />
					</span>
					<span>
						<strong>මගේ ත්‍යාග</strong>
					</span>
					<b aria-hidden="true">›</b>
				</button>
				<button className="ui-row" type="button" onClick={onSettings}>
					<span className="ui-icon">
						<AppIcon name="settings" size={21} />
					</span>
					<span>
						<strong>යෙදුම් සැකසුම්</strong>
					</span>
					<b aria-hidden="true">›</b>
				</button>
				<button className="ui-row" type="button" onClick={onOnboarding}>
					<span className="ui-icon">
						<AppIcon name="sparkle" size={21} />
					</span>
					<span>
						<strong>හැඳින්වීම නැවත බලන්න</strong>
					</span>
					<b aria-hidden="true">›</b>
				</button>
				{onSwitchChild ? (
					<button className="ui-row" type="button" onClick={onSwitchChild}>
						<span className="ui-icon">
							<AppIcon name="user" size={21} />
						</span>
						<span>
							<strong>වෙනත් දරුවෙක්</strong>
						</span>
						<b aria-hidden="true">›</b>
					</button>
				) : null}
				{onSignOut ? (
					<button className="ui-row" type="button" onClick={onSignOut}>
						<span className="ui-icon">
							<AppIcon name="back" size={21} />
						</span>
						<span>
							<strong>ඉවත් වන්න</strong>
						</span>
						<b aria-hidden="true">›</b>
					</button>
				) : null}
			</div>
		</section>
	);
}
