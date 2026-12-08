import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { MissionOutcome } from "../../../mobile-learning-flow/landscape/useHardFirstEpisode";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import {
	Art,
	DenominatorChips,
	DigitChips,
	Fraction,
	NimoSays,
} from "./lightParts";
import {
	decimalText,
	type FractionPart,
	type LightTask,
	type Match,
	readResponse,
	shadeResponse,
	toDecimalResponse,
	toFractionResponse,
} from "./lightRules";
import { lightSounds } from "./lightSounds";

/** Stone 0 (the start) to stone 10 (one whole), evenly along the path. */
const STONES = Array.from({ length: 11 }, (_, at) => at);
const stoneX = (at: number) => 130 + at * 166;
const stoneY = (at: number) =>
	850 - Math.round(36 * Math.sin((at / 10) * Math.PI));
const CHARGE_MS = 380;

/**
 * එළි පාරේ පනිමු! A path of ten equal stepping stones from 0 to 1 through the night garden. A
 * fraction to make a decimal: Nimo jumps to the stone it lands on (hold the jump button and let go
 * when the glow reaches the stone, or tap the stone). A decimal to make a fraction: Nimo stands on
 * it, and the child fills the top and the bottom. Readings: lamps wait on four stones, and Nimo
 * jumps to the stone each reading names. Nothing is checked until the lamps are lit; then the whole
 * garden glows, or the lights flicker while Nimo thinks.
 */
export function LightPath({
	task,
	prompt,
	returning,
	outcome,
	busy,
	evidence,
	onSubmit,
}: {
	task: LightTask;
	prompt: string;
	returning: boolean;
	outcome: MissionOutcome;
	busy: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onSubmit(response: ConstructedResponse): void;
}) {
	const playing = outcome === "playing";
	const [at, setAt] = useState(task.kind === "toFraction" ? task.tenths : 0);
	const [jumps, setJumps] = useState(0);
	const [aim, setAim] = useState<number | null>(null);
	const [trace, setTrace] = useState<string[]>([]);
	const [lit, setLit] = useState<number[]>([]);
	const [matches, setMatches] = useState<Match[]>([]);
	const [revisions, setRevisions] = useState(0);
	const [top, setTop] = useState<number | null>(null);
	const [bottom, setBottom] = useState<number | null>(null);
	const [order, setOrder] = useState<FractionPart[]>([]);
	const [nudge, setNudge] = useState<string | null>(null);
	const charging = useRef<number | null>(null);
	const held = useRef(false);
	const aimed = useRef<number | null>(null);
	const reading =
		task.readings.find(
			(row) => !matches.some((match) => match.readingId === row.id),
		) ?? null;
	const mood =
		outcome === "correct" ? "cheer" : outcome === "wrong" ? "think" : "idle";

	useEffect(
		() => () => {
			if (charging.current !== null) window.clearInterval(charging.current);
		},
		[],
	);

	const ready =
		task.kind === "toDecimal"
			? jumps > 0
			: task.kind === "toFraction"
				? top !== null && bottom !== null
				: task.kind === "read"
					? matches.length === task.readings.length
					: lit.length > 0;

	const jumpTo = (stone: number) => {
		if (!playing) return;
		if (task.kind === "shade") return toggleStone(stone);
		if (task.kind === "toFraction") {
			lightSounds.play("nudge");
			setNudge("නිමෝ දැනටමත් ඒ ගල උඩ! දැන් භාගය හදමු.");
			return;
		}
		evidence.note("digit", stone);
		lightSounds.play("jump");
		lightSounds.play("land", { delay: 0.45 });
		setAt(stone);
		setJumps((count) => count + 1);
		if (task.kind === "toDecimal") {
			setNudge(null);
			setTrace((rows) => [...rows, `tenths:${stone}`]);
			return;
		}
		if (!reading) return;
		if (!task.digits.includes(stone)) {
			lightSounds.play("nudge", { delay: 0.5 });
			setNudge("අපොයි! එතන පහනක් නෑ. පහනක් තියෙන ගලකට පනිමු.");
			return;
		}
		if (matches.some((match) => match.digit === stone)) {
			lightSounds.play("nudge", { delay: 0.5 });
			setNudge("ඒ පහන දැනටමත් පත්තුයි! ආපහු ගන්න පහන තට්ටු කරන්න.");
			return;
		}
		lightSounds.play("light", { delay: 0.5 });
		setNudge(null);
		setMatches([...matches, { readingId: reading.id, digit: stone }]);
	};
	const toggleStone = (stone: number) => {
		if (stone === 0) return;
		evidence.note("digit", stone);
		const on = !lit.includes(stone - 1);
		lightSounds.play(on ? "light" : "dim");
		if (!on) setRevisions((count) => count + 1);
		setLit(on ? [...lit, stone - 1] : lit.filter((part) => part !== stone - 1));
		setTrace((rows) => [...rows, `toggle:${stone - 1}:${on ? "on" : "off"}`]);
	};
	const takeLamp = (digit: number) => {
		if (!playing) return;
		evidence.note("move");
		lightSounds.play("dim");
		setRevisions((count) => count + 1);
		setMatches(matches.filter((match) => match.digit !== digit));
	};

	const startCharge = () => {
		if (!playing || task.kind === "toFraction" || task.kind === "shade") return;
		held.current = true;
		let next = at >= 10 ? 1 : at + 1;
		aimed.current = next;
		setAim(next);
		lightSounds.play("charge");
		charging.current = window.setInterval(() => {
			next = next >= 10 ? 1 : next + 1;
			lightSounds.play("charge");
			aimed.current = next;
			setAim(next);
		}, CHARGE_MS);
	};
	const release = () => {
		if (charging.current === null) return;
		window.clearInterval(charging.current);
		charging.current = null;
		const target = aimed.current;
		aimed.current = null;
		setAim(null);
		if (target !== null) jumpTo(target);
	};

	const submit = () => {
		lightSounds.play("pop");
		if (task.kind === "toDecimal") onSubmit(toDecimalResponse(task, at, trace));
		else if (task.kind === "toFraction")
			onSubmit(toFractionResponse(task, top ?? 0, bottom ?? 0, order, trace));
		else if (task.kind === "read") onSubmit(readResponse(matches, revisions));
		else onSubmit(shadeResponse(task, lit, trace, revisions));
	};

	const glowing = (stone: number) =>
		outcome === "correct" ||
		(task.kind === "shade"
			? lit.includes(stone - 1)
			: task.kind === "read"
				? matches.some((match) => match.digit === stone)
				: stone > 0 && stone <= at);
	const said =
		outcome === "correct"
			? "හරියටම හරි! පාර එළිය වුණා!"
			: outcome === "wrong"
				? "අපොයි! පහන් ටිකක් නිවුණා."
				: (nudge ??
					(task.kind === "read" && reading && matches.length > 0
						? "දැන් මේ කියවීමට හරි ගලට පනිමු!"
						: `${returning ? "අලුත් එළි පාරක්! " : ""}${prompt}`));

	return (
		<div
			className="light-path"
			data-kind={task.kind}
			data-outcome={outcome}
			data-ready={ready || undefined}
		>
			<Art art="firefly" className="path-firefly" />
			<Art art="firefly" className="path-firefly path-firefly-2" />
			<Art art="firefly" className="path-firefly path-firefly-3" />
			<NimoSays mood={mood} className="path-nimo-says">
				{said}
			</NimoSays>
			<div className="path-sign" data-kind={task.kind}>
				{task.kind === "toDecimal" && (
					<p className="sign-line">
						<Fraction top={task.tenths} bottom={10} /> ={" "}
						<strong className="sign-answer">
							{jumps > 0 ? decimalText(at) : "?"}
						</strong>
					</p>
				)}
				{task.kind === "toFraction" && (
					<>
						<p className="sign-line">
							<strong>{decimalText(task.tenths)}</strong> ={" "}
							<Fraction top={top ?? "?"} bottom={bottom ?? "?"} />
						</p>
						<DigitChips
							chosen={top}
							disabled={!playing}
							onChoose={(value) => {
								evidence.note("move");
								lightSounds.play("tap");
								setTop(value);
								setOrder((rows) => [...rows, "numerator"]);
								setTrace((rows) => [...rows, `numerator:${value}`]);
							}}
						/>
						<DenominatorChips
							chosen={bottom}
							disabled={!playing}
							onChoose={(value) => {
								evidence.note("move");
								lightSounds.play("chip");
								setBottom(value);
								setOrder((rows) => [...rows, "denominator"]);
								setTrace((rows) => [...rows, `denominator:${value}`]);
							}}
						/>
					</>
				)}
				{task.kind === "read" && (
					<p className="sign-line sign-reading">
						{reading ? reading.label : "හැම පහනක්ම පත්තුයි!"}
					</p>
				)}
				{task.kind === "shade" && (
					<p className="sign-line">
						<strong>{decimalText(task.tenths)}</strong>
						<span className="sign-small">
							{" "}
							= <Fraction top={lit.length} bottom={10} />
						</span>
					</p>
				)}
			</div>
			<div className="path-stones">
				{STONES.map((stone) => {
					const lamp =
						task.kind === "read" && task.digits.includes(stone)
							? matches.some((match) => match.digit === stone)
							: null;
					return (
						<div
							key={stone}
							className="stone-spot"
							data-aim={aim === stone || undefined}
							data-glow={glowing(stone) || undefined}
							style={
								{
									left: `calc(var(--px) * ${stoneX(stone)})`,
									top: `calc(var(--px) * ${stoneY(stone)})`,
									"--delay": `${stone * 70}ms`,
								} as CSSProperties
							}
						>
							{lamp !== null && (
								<button
									type="button"
									className="stone-lamp"
									data-lit={lamp || undefined}
									disabled={!playing || !lamp}
									aria-label={`පහන ${decimalText(stone)}`}
									onClick={() => takeLamp(stone)}
								>
									🪔
								</button>
							)}
							<button
								type="button"
								className="stone"
								disabled={!playing || (task.kind === "shade" && stone === 0)}
								aria-label={`ගල ${decimalText(stone)}`}
								onClick={() => jumpTo(stone)}
							>
								<Art
									art={glowing(stone) ? "stoneLit" : "stoneDark"}
									className="stone-art"
								/>
								<b className="stone-word">{decimalText(stone)}</b>
							</button>
						</div>
					);
				})}
			</div>
			<span
				className="path-nimo"
				data-jumping={jumps || undefined}
				key={`nimo-${jumps}`}
				style={{
					left: `calc(var(--px) * ${stoneX(at)})`,
					top: `calc(var(--px) * ${stoneY(at)})`,
				}}
				aria-hidden="true"
			>
				<Art
					art={
						outcome === "correct"
							? "nimoCheer"
							: outcome === "wrong"
								? "nimoThink"
								: jumps > 0
									? "nimoRun"
									: "nimoIdle"
					}
					className="path-nimo-art"
				/>
			</span>
			{(task.kind === "toDecimal" || task.kind === "read") && (
				<button
					type="button"
					className="jump-button"
					disabled={!playing}
					onPointerDown={startCharge}
					onPointerUp={release}
					onPointerLeave={release}
					onPointerCancel={release}
					onClick={() => {
						// A hold already jumped; a plain tap (or the keyboard) hops one stone on.
						if (held.current) {
							held.current = false;
							return;
						}
						jumpTo(at >= 10 ? 1 : at + 1);
					}}
				>
					🦶 පනිමු!
					{jumps === 0 && playing && (
						<Art art="handHold" className="jump-hand" />
					)}
				</button>
			)}
			{ready && (
				<button
					type="button"
					className="game-action path-send"
					disabled={busy || !playing}
					onClick={submit}
				>
					✨ පහන් දල්වමු!
				</button>
			)}
		</div>
	);
}
