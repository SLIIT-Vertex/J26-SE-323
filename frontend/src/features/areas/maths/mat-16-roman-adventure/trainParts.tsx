import type { ReactNode } from "react";
import { type TrainArtKey, trainArtReady, trainArtUrl } from "./trainArt";
import { type RomanSymbol, SYMBOLS, shown } from "./trainRules";

/** A picture from the art manifest, or a placeholder shape until the art is ready. */
export function Art({
	art,
	className,
}: {
	art: TrainArtKey;
	className?: string;
}) {
	return trainArtReady(art) ? (
		<img className={className} src={trainArtUrl(art)} alt="" />
	) : (
		<span className={`${className ?? ""} train-shape`} data-art={art} />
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

/** A wooden station sign with a numeral (or a number) written on it. */
export function RomanSign({
	text,
	className,
}: {
	text: string;
	className?: string;
}) {
	return (
		<span className={`roman-sign ${className ?? ""}`}>
			<b>{text}</b>
		</span>
	);
}

/** One wooden I, V or X tile. */
export function LetterTile({ symbol }: { symbol: RomanSymbol }) {
	return (
		<span className="letter-tile">
			<Art art="tileWood" className="letter-tile-art" />
			<b>{shown(symbol)}</b>
		</span>
	);
}

/** The tray of I, V and X tiles, and a rub-out key. */
export function TileTray({
	ghost,
	disabled = false,
	onAdd,
	onRubOut,
}: {
	ghost?: RomanSymbol | null;
	disabled?: boolean;
	onAdd(symbol: RomanSymbol): void;
	onRubOut(): void;
}) {
	return (
		<div className="tile-tray">
			{SYMBOLS.map((symbol) => (
				<button
					key={symbol}
					type="button"
					className="tile-pick"
					data-ghost={ghost === symbol || undefined}
					disabled={disabled}
					aria-label={`කෑල්ල ${shown(symbol)}`}
					onClick={() => onAdd(symbol)}
				>
					<LetterTile symbol={symbol} />
				</button>
			))}
			<button
				type="button"
				className="tile-rub"
				disabled={disabled}
				aria-label="අයින් කරමු"
				onClick={onRubOut}
			>
				⌫
			</button>
		</div>
	);
}

/** A little number wheel (◀ 7 ▶) for what a sign is worth; starts empty. */
export function ValueWheel({
	label,
	value,
	disabled = false,
	onChange,
}: {
	label: string;
	value: number | null;
	disabled?: boolean;
	onChange(value: number): void;
}) {
	const step = (by: number) =>
		onChange(Math.min(20, Math.max(1, (value ?? (by > 0 ? 0 : 21)) + by)));
	return (
		<fieldset className="value-wheel" aria-label={label}>
			<button
				type="button"
				aria-label={`${label} අඩු කරමු`}
				disabled={disabled}
				onClick={() => step(-1)}
			>
				◀
			</button>
			<b>{value ?? "?"}</b>
			<button
				type="button"
				aria-label={`${label} වැඩි කරමු`}
				disabled={disabled}
				onClick={() => step(1)}
			>
				▶
			</button>
		</fieldset>
	);
}
