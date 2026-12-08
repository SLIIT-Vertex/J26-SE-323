import { type ReactNode, useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import {
	CHIP_ART,
	type LightArtKey,
	lightArtReady,
	lightArtUrl,
} from "./lightArt";
import {
	DENOMINATORS,
	decimalText,
	type FractionPart,
	type LightTask,
	type Match,
	readResponse,
	shadeResponse,
	targetOf,
	toDecimalResponse,
	toFractionResponse,
} from "./lightRules";
import { lightSounds } from "./lightSounds";

/** A picture from the art manifest, or a placeholder shape until the art is ready. */
export function Art({
	art,
	className,
}: {
	art: LightArtKey;
	className?: string;
}) {
	return lightArtReady(art) ? (
		<img className={className} src={lightArtUrl(art)} alt="" />
	) : (
		<span className={`${className ?? ""} light-shape`} data-art={art} />
	);
}

/** Nimo with a speech bubble: every instruction and every reaction is said by him. */
export function NimoSays({
	mood = "idle",
	children,
	className,
}: {
	mood?: "idle" | "cheer" | "think";
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={`nimo-says ${className ?? ""}`} data-mood={mood}>
			<Art
				art={
					mood === "cheer"
						? "nimoCheer"
						: mood === "think"
							? "nimoThink"
							: "nimoIdle"
				}
				className="nimo-says-art"
			/>
			<p className="nimo-says-bubble" role="status">
				{children}
			</p>
		</div>
	);
}

/** A fraction written the school way: the top number over a bar over the bottom one. */
export function Fraction({
	top,
	bottom,
	className,
}: {
	top: ReactNode;
	bottom: ReactNode;
	className?: string;
}) {
	return (
		<span className={`fraction ${className ?? ""}`}>
			<b>{top}</b>
			<i aria-hidden="true" />
			<b>{bottom}</b>
		</span>
	);
}

/** Chips for the bottom of the fraction: 1, 10 or 100. */
export function DenominatorChips({
	chosen,
	ghost,
	disabled = false,
	onChoose,
}: {
	chosen: number | null;
	ghost?: number | null;
	disabled?: boolean;
	onChoose(value: number): void;
}) {
	return (
		<span className="chip-row">
			{DENOMINATORS.map((value) => (
				<button
					key={value}
					type="button"
					className="den-chip"
					data-chosen={chosen === value || undefined}
					data-ghost={ghost === value || undefined}
					disabled={disabled}
					aria-label={`යට ${value}`}
					onClick={() => onChoose(value)}
				>
					<Art art={CHIP_ART[value] ?? "chipBlue"} className="den-chip-art" />
					<b>{value}</b>
				</button>
			))}
		</span>
	);
}

/** One-tap digits 1–9 (the top of the fraction). */
export function DigitChips({
	chosen,
	disabled = false,
	onChoose,
}: {
	chosen: number | null;
	disabled?: boolean;
	onChoose(value: number): void;
}) {
	return (
		<span className="digit-row">
			{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => (
				<button
					key={value}
					type="button"
					className="digit-chip"
					data-chosen={chosen === value || undefined}
					disabled={disabled}
					aria-label={`උඩ ${value}`}
					onClick={() => onChoose(value)}
				>
					{value}
				</button>
			))}
		</span>
	);
}

type Evidence = ReturnType<typeof useMoveEvidence>;

/**
 * The help games' shared counting: light parts of a whole one by one (wheel sections or lantern
 * boxes); the lit count becomes the decimal, the top of the fraction, or a reading's decimal.
 */
export function useTenthsBoard(
	task: LightTask,
	{
		demo,
		evidence,
		onResponse,
	}: {
		demo: boolean;
		evidence: Evidence;
		onResponse(response: ConstructedResponse | null): void;
	},
) {
	const first = targetOf(task, 0);
	const [lit, setLit] = useState<number[]>(() =>
		demo && task.kind !== "read"
			? Array.from({ length: first }, (_, at) => at)
			: [],
	);
	const [trace, setTrace] = useState<string[]>([]);
	const [revisions, setRevisions] = useState(0);
	const [matches, setMatches] = useState<Match[]>(() =>
		demo && task.kind === "read"
			? task.readings.map((row) => ({ readingId: row.id, digit: row.digit }))
			: [],
	);
	const [den, setDen] = useState<number | null>(demo ? 10 : null);
	const [order, setOrder] = useState<FractionPart[]>([]);
	const round = matches.length;
	const reading = task.kind === "read" ? (task.readings[round] ?? null) : null;
	const target = targetOf(task, round);
	const done =
		task.kind === "read" ? round >= task.readings.length : lit.length > 0;

	useEffect(() => {
		if (demo) return onResponse(null);
		if (task.kind === "read")
			return onResponse(
				round >= task.readings.length ? readResponse(matches, revisions) : null,
			);
		if (lit.length === 0) return onResponse(null);
		if (task.kind === "shade")
			return onResponse(shadeResponse(task, lit, trace, revisions));
		if (task.kind === "toDecimal")
			return onResponse(toDecimalResponse(task, lit.length, trace));
		onResponse(
			den === null
				? null
				: toFractionResponse(task, lit.length, den, order, trace),
		);
	}, [
		demo,
		task,
		lit,
		trace,
		revisions,
		matches,
		round,
		den,
		order,
		onResponse,
	]);

	const toggle = (index: number) => {
		if (demo || (task.kind === "read" && !reading)) return;
		evidence.note("digit", index);
		const on = !lit.includes(index);
		lightSounds.play(on ? "light" : "dim");
		if (!on) setRevisions((count) => count + 1);
		setLit(on ? [...lit, index] : lit.filter((part) => part !== index));
		setTrace((rows) => [
			...rows,
			task.kind === "toFraction"
				? `numerator:${on ? lit.length + 1 : lit.length - 1}`
				: task.kind === "toDecimal"
					? `tenths:${on ? lit.length + 1 : lit.length - 1}`
					: `toggle:${index}:${on ? "on" : "off"}`,
		]);
		if (task.kind === "toFraction") setOrder((rows) => [...rows, "numerator"]);
	};
	const chooseDen = (value: number) => {
		if (demo) return;
		evidence.note("move");
		lightSounds.play("chip");
		setDen(value);
		setOrder((rows) => [...rows, "denominator"]);
		setTrace((rows) => [...rows, `denominator:${value}`]);
	};
	const finishReading = () => {
		if (demo || !reading || lit.length === 0) return;
		evidence.note("move");
		lightSounds.play("ding");
		setMatches([...matches, { readingId: reading.id, digit: lit.length }]);
		setLit([]);
	};

	return {
		lit,
		den,
		matches,
		reading,
		target,
		done,
		toggle,
		chooseDen,
		finishReading,
	};
}

/** What the help games show beside the lit parts: the target, and what the lit parts make. */
export function TenthsCard({
	task,
	board,
	hint,
	demo,
}: {
	task: LightTask;
	board: ReturnType<typeof useTenthsBoard>;
	hint: boolean;
	demo: boolean;
}) {
	const count = board.lit.length;
	return (
		<div className="tenths-card" data-kind={task.kind}>
			{task.kind === "read" ? (
				<>
					{board.reading ? (
						<>
							<p className="reading-card">{board.reading.label}</p>
							<p className="tenths-live">
								<Fraction top={count} bottom={10} /> ={" "}
								<strong>{decimalText(count)}</strong>
							</p>
							{!demo && (
								<button
									type="button"
									className="game-action tenths-done"
									disabled={count === 0}
									onClick={board.finishReading}
								>
									✓ මේක තමයි!
								</button>
							)}
						</>
					) : null}
					<ul className="reading-done">
						{board.matches.map((row) => (
							<li key={row.readingId}>
								<strong>{decimalText(row.digit)}</strong>
								{
									task.readings.find((reading) => reading.id === row.readingId)
										?.label
								}
							</li>
						))}
					</ul>
				</>
			) : task.kind === "toFraction" ? (
				<>
					<p className="tenths-goal">
						<strong>{decimalText(task.tenths)}</strong> ={" "}
						<Fraction top={count || "?"} bottom={board.den ?? "?"} />
					</p>
					<DenominatorChips
						chosen={board.den}
						ghost={hint ? 10 : null}
						disabled={demo}
						onChoose={board.chooseDen}
					/>
				</>
			) : task.kind === "toDecimal" ? (
				<p className="tenths-goal">
					<Fraction top={task.tenths} bottom={10} /> ={" "}
					<strong>{count ? decimalText(count) : "0.?"}</strong>
				</p>
			) : (
				<>
					<p className="tenths-goal">
						<strong>{decimalText(task.tenths)}</strong>
					</p>
					<p className="tenths-live tenths-small">
						එළිය කළේ <Fraction top={count} bottom={10} />
					</p>
				</>
			)}
		</div>
	);
}
