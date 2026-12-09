/**
 * Art for Nimo's Toy Railway. A file is used only when `ready` is true; until then the games draw
 * a placeholder shape in its place. Paths starting with "/" are shared art (Nimo); `kit/` holds the
 * open-licence (CC0) pieces: blank letter tiles, the wooden panel, a round button, a marker, smoke,
 * sparkles and a hand prompt.
 */

import { NIMO } from "../../../mobile-learning-flow/landscape/nimo";

export const TRAIN_ART_ROOT = "/curriculum/game/G5-AREA-MAT-16";

export const TRAIN_ART = {
	nimoIdle: { file: NIMO.idle, ready: true },
	nimoCheer: { file: NIMO.cheer, ready: true },
	nimoThink: { file: NIMO.think, ready: true },
	/** The village railway behind all three games. */
	bgRailway: { file: "bg-railway.webp", ready: true },
	/** The toy steam engine and its passenger carriage, side view facing right. */
	engine: { file: "engine.webp", ready: true },
	carriage: { file: "carriage.webp", ready: true },
	/** A little station with a blank sign board (the game writes its numeral). */
	station: { file: "station.webp", ready: true },
	/** The points lever: its base, and the handle that tips left, up or right. */
	leverBase: { file: "lever-base.webp", ready: true },
	leverHandle: { file: "lever-handle.webp", ready: true },
	/** The sign-stamping machine with an empty sign window. */
	signMachine: { file: "sign-machine.webp", ready: true },
	tileWood: { file: "kit/tile-wood.png", ready: true },
	tileYellow: { file: "kit/tile-yellow.png", ready: true },
	tileBrown: { file: "kit/tile-brown.png", ready: true },
	marker: { file: "kit/marker.png", ready: true },
	smoke: { file: "kit/smoke.png", ready: true },
	sparkle: { file: "kit/sparkle.png", ready: true },
	starBurst: { file: "kit/star-burst.png", ready: true },
	handTap: { file: "kit/hand-tap.png", ready: true },
} as const satisfies Record<string, { file: string; ready: boolean }>;

export type TrainArtKey = keyof typeof TRAIN_ART;

export function trainArtUrl(key: TrainArtKey): string {
	const file: string = TRAIN_ART[key].file;
	return file.startsWith("/") ? file : `${TRAIN_ART_ROOT}/${file}`;
}

export function trainArtReady(key: TrainArtKey): boolean {
	return TRAIN_ART[key].ready;
}
