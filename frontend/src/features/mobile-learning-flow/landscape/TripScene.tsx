import { type CSSProperties, useEffect, useState } from "react";
import { NIMO } from "./nimo";
import type { TripProgress } from "./useHardFirstEpisode";
import "./trip.css";

/** What a game shows of its trip: the scene behind it, one piece per mission, and the finale words. */
export type TripArt = {
	/** The game's background, behind the little scene. */
	backdrop?: string;
	/** One picture per mission, in order (repeats from the start if the trip is longer). */
	pieces: readonly string[];
	finaleTitle: string;
	finaleLines: readonly string[];
};

/** Long enough that a tap meant for the last answer does not press the finale's button. */
const FINALE_BUTTON_DELAY_MS = 900;

function pieceAt(art: TripArt, index: number) {
	return art.pieces[index % art.pieces.length] ?? "";
}

/**
 * The trip so far, as a little scene that fills up: one slot per mission, the earned pieces in
 * place (the newest pops in) and the rest waiting as faded outlines. A first-try solve adds a star.
 */
export function TripScene({
	trip,
	art,
	size = "card",
}: {
	trip: TripProgress;
	art: TripArt;
	size?: "card" | "finale";
}) {
	const earned = trip.results.length;
	return (
		<div
			className={`trip-scene is-${size}`}
			role="img"
			aria-label={`${earned} / ${trip.length}`}
			style={
				art.backdrop
					? ({ "--trip-bg": `url("${art.backdrop}")` } as CSSProperties)
					: undefined
			}
		>
			{Array.from({ length: trip.length }, (_, index) => {
				const result = trip.results[index];
				const state = !result
					? "is-waiting"
					: index === earned - 1 && size === "card"
						? "is-earned is-new"
						: "is-earned";
				return (
					<span
						// The slots never reorder: each index is one mission of the trip.
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed slots
						key={index}
						className={`trip-slot ${state}`}
						data-trip-result={result ?? "waiting"}
						style={{ "--trip-slot": index } as CSSProperties}
					>
						<img src={pieceAt(art, index)} alt="" draggable={false} />
						{result === "solved" && (
							<span className="trip-star" aria-hidden="true">
								★
							</span>
						)}
					</span>
				);
			})}
		</div>
	);
}

/**
 * The end of a visit: Nimo cheers in front of the finished scene, and one big button takes the
 * child back to choose another game. There is no "play again" here on purpose.
 */
export function TripFinale({
	trip,
	art,
	onPress,
	onDone,
}: {
	trip: TripProgress;
	art: TripArt;
	/** Runs on the button press before `onDone` (e.g. a click sound). */
	onPress?(): void;
	/** Leave the game for the game list. */
	onDone(): void;
}) {
	const [ready, setReady] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setReady(true), FINALE_BUTTON_DELAY_MS);
		return () => clearTimeout(timer);
	}, []);
	return (
		<div className="trip-finale" data-trip-finale="">
			<div className="trip-confetti" aria-hidden="true">
				{Array.from({ length: 18 }, (_, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: decoration only
					<i key={index} style={{ "--confetti": index } as CSSProperties} />
				))}
			</div>
			<img className="trip-finale-nimo" src={NIMO.cheer} alt="" />
			<div
				className="trip-finale-card"
				role="dialog"
				aria-label={art.finaleTitle}
			>
				<h2>{art.finaleTitle}</h2>
				{art.finaleLines.map((line) => (
					<p key={line}>{line}</p>
				))}
				<TripScene trip={trip} art={art} size="finale" />
				<button
					type="button"
					className="game-action trip-finale-action"
					disabled={!ready}
					onClick={() => {
						onPress?.();
						onDone();
					}}
				>
					වෙනත් ක්‍රීඩාවක් තෝරමු
				</button>
			</div>
		</div>
	);
}
