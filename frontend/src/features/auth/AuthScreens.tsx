// biome-ignore-all lint/a11y/useButtonType: this application contains no HTML forms; all buttons are application actions.

// The pages a parent sees before the child starts: welcome, sign in, sign up, choose a child,
// add a child, and the child's PIN. Children never type a password; the parent signs in once,
// and each child opens their own profile with a 4-digit PIN.

import { type ReactNode, useEffect, useState } from "react";
import {
	AppIcon,
	BrandMark,
	LearnerAvatar,
	Mascot,
} from "../mobile-learning-flow/shell/common";
import { type AuthApi, type Child, authApi, authMessage } from "./api";
import { session } from "./session";
import "./auth.css";

// ---- shared pieces --------------------------------------------------------------------------------

/** One pill field. Screen readers read the label; on screen the pill shows it as its placeholder. */
function Field({
	label,
	id,
	children,
}: {
	label: string;
	id: string;
	children: ReactNode;
}) {
	return (
		<div className="auth-field">
			<label className="sr-only" htmlFor={id}>
				{label}
			</label>
			{children}
		</div>
	);
}

function Problem({ message }: { message: string | null }) {
	return message ? (
		<p className="auth-problem" role="alert">
			{message}
		</p>
	) : null;
}

function Back({ onBack, label }: { onBack(): void; label: string }) {
	return (
		<button
			type="button"
			className="setup-back"
			aria-label={label}
			onClick={onBack}
		>
			<AppIcon name="back" size={19} />
		</button>
	);
}

/** The coloured band at the top of a page, and the white sheet that holds the form. */
function Panel({
	title,
	note,
	onBack,
	backLabel = "ආපසු",
	link,
	className = "",
	children,
}: {
	title: string;
	note?: string;
	onBack?(): void;
	backLabel?: string;
	link?: { label: string; onClick(): void };
	className?: string;
	children: ReactNode;
}) {
	return (
		<section className={`auth-screen ${className}`.trim()}>
			<header className="auth-top">
				<div className="auth-top__bar">
					{onBack ? <Back onBack={onBack} label={backLabel} /> : <span />}
					{link ? (
						<button
							type="button"
							className="auth-top__link"
							onClick={link.onClick}
						>
							{link.label}
						</button>
					) : null}
				</div>
				<h1>{title}</h1>
				{note ? <p>{note}</p> : null}
			</header>
			<div className="auth-sheet">{children}</div>
		</section>
	);
}

// ---- welcome --------------------------------------------------------------------------------------

export function AuthWelcome({
	onSignIn,
	onSignUp,
}: {
	onSignIn(): void;
	onSignUp(): void;
}) {
	return (
		<section className="auth-welcome">
			<div className="auth-welcome__art">
				<BrandMark variant="primary" className="auth-welcome__logo" />
				<Mascot pose="wave" className="auth-welcome__mascot" />
			</div>
			<div className="auth-welcome__card">
				<h1>සාදරයෙන් පිළිගනිමු!</h1>
				<p>දරුවාගේ ඉගෙනීම එකම තැනකින්. දෙමාපිය ගිණුමකින් ආරම්භ කරන්න.</p>
				<div className="auth-welcome__actions">
					<button
						type="button"
						className="auth-welcome__primary"
						onClick={onSignIn}
					>
						පිවිසෙන්න
					</button>
					<button
						type="button"
						className="auth-welcome__secondary"
						onClick={onSignUp}
					>
						ලියාපදිංචි වන්න
					</button>
				</div>
			</div>
		</section>
	);
}

// ---- sign in --------------------------------------------------------------------------------------

export function SignIn({
	onSignedIn,
	onSignUp,
	onBack,
	api = authApi,
}: {
	onSignedIn(): void;
	onSignUp(): void;
	onBack?(): void;
	api?: AuthApi;
}) {
	const [login, setLogin] = useState("");
	const [password, setPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	async function submit() {
		setBusy(true);
		setProblem(null);
		try {
			await session.signIn(login, password, api);
			onSignedIn();
		} catch (error) {
			setProblem(authMessage(error));
			setBusy(false);
		}
	}

	return (
		<Panel
			title="පිවිසෙන්න"
			note="දෙමාපිය ගිණුමට පිවිසෙන්න."
			onBack={onBack}
			link={{ label: "ලියාපදිංචි වන්න", onClick: onSignUp }}
		>
			<Field label="දුරකථන අංකය හෝ ඊමේල්" id="auth-sign-in-login">
				<input
					id="auth-sign-in-login"
					placeholder="දුරකථන අංකය හෝ ඊමේල්"
					value={login}
					onChange={(event) => setLogin(event.target.value)}
					inputMode="email"
					autoComplete="username"
				/>
			</Field>
			<Field label="මුරපදය" id="auth-sign-in-password">
				<input
					id="auth-sign-in-password"
					placeholder="මුරපදය"
					type="password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					autoComplete="current-password"
				/>
			</Field>
			<Problem message={problem} />
			<button
				className="primary-action"
				disabled={busy || !login.trim() || !password}
				onClick={submit}
			>
				{busy ? "පිවිසෙමින්…" : "පිවිසෙන්න"}
			</button>
			<button className="text-action auth-switch" onClick={onSignUp}>
				ගිණුමක් නැද්ද? අලුතින් සාදන්න
			</button>
		</Panel>
	);
}

// ---- sign up --------------------------------------------------------------------------------------

export function SignUp({
	onSignedUp,
	onSignIn,
	api = authApi,
}: {
	onSignedUp(): void;
	onSignIn(): void;
	api?: AuthApi;
}) {
	const [name, setName] = useState("");
	const [login, setLogin] = useState("");
	const [password, setPassword] = useState("");
	const [again, setAgain] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const mismatch = again.length > 0 && again !== password;

	async function submit() {
		if (password.length < 8) {
			setProblem("මුරපදයට අවම වශයෙන් අකුරු 8ක් තිබිය යුතුයි.");
			return;
		}
		setBusy(true);
		setProblem(null);
		try {
			await session.signUp(login, password, name.trim(), api);
			onSignedUp();
		} catch (error) {
			setProblem(authMessage(error));
			setBusy(false);
		}
	}

	return (
		<Panel
			title="ලියාපදිංචි වන්න"
			note="දරුවාගේ ඉගෙනීම මෙම ගිණුමෙන් බලා ගත හැක."
			onBack={onSignIn}
			backLabel="පිවිසීමට ආපසු"
			link={{ label: "පිවිසෙන්න", onClick: onSignIn }}
		>
			<Field label="ඔබේ නම" id="auth-sign-up-name">
				<input
					id="auth-sign-up-name"
					placeholder="ඔබේ නම"
					value={name}
					maxLength={60}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="දුරකථන අංකය හෝ ඊමේල්" id="auth-sign-up-login">
				<input
					id="auth-sign-up-login"
					placeholder="දුරකථන අංකය හෝ ඊමේල්"
					value={login}
					onChange={(event) => setLogin(event.target.value)}
					inputMode="email"
					autoComplete="username"
				/>
			</Field>
			<Field label="මුරපදය (අකුරු 8ක් හෝ වැඩි)" id="auth-sign-up-password">
				<input
					id="auth-sign-up-password"
					placeholder="මුරපදය (අකුරු 8ක් හෝ වැඩි)"
					type="password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					autoComplete="new-password"
				/>
			</Field>
			<Field label="මුරපදය නැවත" id="auth-sign-up-again">
				<input
					id="auth-sign-up-again"
					placeholder="මුරපදය නැවත"
					type="password"
					value={again}
					onChange={(event) => setAgain(event.target.value)}
					autoComplete="new-password"
				/>
			</Field>
			<Problem message={mismatch ? "මුරපද දෙක සමාන නැත." : problem} />
			<button
				className="primary-action"
				disabled={
					busy ||
					!name.trim() ||
					!login.trim() ||
					!password ||
					again !== password
				}
				onClick={submit}
			>
				{busy ? "සාදමින්…" : "ගිණුම සාදන්න"}
			</button>
			<button className="text-action auth-switch" onClick={onSignIn}>
				දැනටමත් ගිණුමක් තිබේද? පිවිසෙන්න
			</button>
		</Panel>
	);
}

// ---- choose a child -------------------------------------------------------------------------------

export function ChooseChild({
	onChoose,
	onAddChild,
	onSignedOut,
	api = authApi,
}: {
	onChoose(child: Child): void;
	onAddChild(): void;
	onSignedOut(): void;
	api?: AuthApi;
}) {
	const [children, setChildren] = useState<Child[] | null>(null);
	const [problem, setProblem] = useState<string | null>(null);

	useEffect(() => {
		let alive = true;
		session
			.parentToken(api)
			.then((token) => api.children(token))
			.then((list) => alive && setChildren(list))
			.catch((error) => {
				if (!alive) return;
				if (!session.isSignedIn()) onSignedOut();
				else setProblem(authMessage(error));
			});
		return () => {
			alive = false;
		};
	}, [api, onSignedOut]);

	return (
		<Panel title="කවුද අද ඉගෙන ගන්නේ?" note="ඔබගේ නම තෝරන්න.">
			<Problem message={problem} />
			{children === null && !problem ? <p role="status">පූරණය වෙමින්…</p> : null}
			{children && children.length === 0 ? (
				<p className="quiet">තවම දරුවෙකු එක් කර නැත. පළමු දරුවා එක් කරන්න.</p>
			) : null}
			<div className="auth-children">
				{(children ?? []).map((child, index) => (
					<button
						type="button"
						className="auth-child"
						key={child.id}
						onClick={() => onChoose(child)}
					>
						<LearnerAvatar
							tone={(["pink", "rose", "white"] as const)[index % 3]}
						/>
						<strong>{child.display_name ?? "දරුවා"}</strong>
					</button>
				))}
				<button
					type="button"
					className="auth-child auth-child--add"
					onClick={onAddChild}
				>
					<span className="auth-plus" aria-hidden="true">
						+
					</span>
					<strong>දරුවෙකු එක් කරන්න</strong>
				</button>
			</div>
			<button
				className="text-action auth-sign-out"
				onClick={async () => {
					await session.signOut(api);
					onSignedOut();
				}}
			>
				ඉවත් වන්න
			</button>
		</Panel>
	);
}

// ---- add a child ----------------------------------------------------------------------------------

export function AddChild({
	onAdded,
	onBack,
	api = authApi,
}: {
	onAdded(child: Child): void;
	onBack(): void;
	api?: AuthApi;
}) {
	const [name, setName] = useState("");
	const [language, setLanguage] = useState<"si" | "ta">("si");
	const [pin, setPin] = useState("");
	const [again, setAgain] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const digits = (value: string) => value.replace(/\D/g, "").slice(0, 4);
	const ready = name.trim() && pin.length === 4 && again === pin;

	async function submit() {
		setBusy(true);
		setProblem(null);
		try {
			const child = await api.addChild(await session.parentToken(api), {
				display_name: name.trim(),
				preferred_language: language,
				pin,
			});
			onAdded(child);
		} catch (error) {
			setProblem(authMessage(error));
			setBusy(false);
		}
	}

	return (
		<Panel title="දරුවෙකු එක් කරමු" note="5 ශ්‍රේණිය" onBack={onBack}>
			<Field label="දරුවාගේ නම" id="auth-child-name">
				<input
					id="auth-child-name"
					placeholder="දරුවාගේ නම"
					value={name}
					maxLength={60}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<fieldset className="auth-languages">
				<legend>ඉගෙනුම් භාෂාව</legend>
				{(
					[
						["si", "සිංහල"],
						["ta", "தமிழ்"],
					] as const
				).map(([code, label]) => (
					<button
						type="button"
						key={code}
						lang={code}
						aria-pressed={language === code}
						onClick={() => setLanguage(code)}
					>
						{label}
					</button>
				))}
			</fieldset>
			<Field label="රහස් PIN අංකය (ඉලක්කම් 4ක්)" id="auth-child-pin">
				<input
					id="auth-child-pin"
					placeholder="රහස් PIN අංකය (ඉලක්කම් 4ක්)"
					type="password"
					inputMode="numeric"
					value={pin}
					onChange={(event) => setPin(digits(event.target.value))}
					autoComplete="off"
				/>
			</Field>
			<Field label="PIN නැවත" id="auth-child-pin-again">
				<input
					id="auth-child-pin-again"
					placeholder="PIN නැවත"
					type="password"
					inputMode="numeric"
					value={again}
					onChange={(event) => setAgain(digits(event.target.value))}
					autoComplete="off"
				/>
			</Field>
			<Problem
				message={
					again.length === 4 && again !== pin ? "PIN දෙක සමාන නැත." : problem
				}
			/>
			<p className="quiet auth-note">
				දරුවා තම පැතිකඩ විවෘත කිරීමට මෙම PIN එක භාවිත කරයි. සහෝදර සහෝදරියන්ගේ පිළිතුරු මිශ්‍ර
				නොවේ.
			</p>
			<button
				className="primary-action"
				disabled={busy || !ready}
				onClick={submit}
			>
				{busy ? "එක් කරමින්…" : "දරුවා එක් කරන්න"}
			</button>
		</Panel>
	);
}

// ---- the child's PIN ------------------------------------------------------------------------------

export function ChildPin({
	child,
	onOpened,
	onBack,
	api = authApi,
}: {
	child: Child;
	onOpened(child: Child): void;
	onBack(): void;
	api?: AuthApi;
}) {
	const [pin, setPin] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	async function check(full: string) {
		setBusy(true);
		setProblem(null);
		try {
			await session.selectChild(child, full, api);
			onOpened(child);
		} catch (error) {
			setProblem(authMessage(error));
			setPin("");
			setBusy(false);
		}
	}

	function press(digit: string) {
		if (busy || pin.length >= 4) return;
		const next = pin + digit;
		setPin(next);
		if (next.length === 4) void check(next);
	}

	return (
		<Panel
			title={child.display_name ?? "දරුවා"}
			note="ඔබේ රහස් PIN අංකය ඔබන්න"
			onBack={onBack}
			backLabel="දරුවන් වෙත ආපසු"
			className="auth-pin-screen"
		>
			<LearnerAvatar tone="pink" />
			<div
				className="auth-dots"
				role="img"
				aria-label={`ඉලක්කම් ${pin.length} / 4`}
			>
				{[0, 1, 2, 3].map((index) => (
					<i
						key={index}
						className={index < pin.length ? "is-filled" : undefined}
					/>
				))}
			</div>
			<Problem message={problem} />
			<div className="auth-keypad">
				{["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
					<button
						type="button"
						key={digit}
						disabled={busy}
						onClick={() => press(digit)}
					>
						{digit}
					</button>
				))}
				<span />
				<button type="button" disabled={busy} onClick={() => press("0")}>
					0
				</button>
				<button
					type="button"
					aria-label="මකන්න"
					disabled={busy || pin.length === 0}
					onClick={() => setPin(pin.slice(0, -1))}
				>
					⌫
				</button>
			</div>
		</Panel>
	);
}
