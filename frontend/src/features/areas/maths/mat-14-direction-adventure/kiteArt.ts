/**
 * Art for Nimo's Kite Day. A file is used only when `ready` is true; until then the games draw a
 * placeholder shape in its place. Paths starting with "/" are shared art (Nimo); `kit/` holds the
 * open-licence (CC0) pieces: the compass rose and parchment, flags, the path line and its marker,
 * clouds, hand prompts, buttons and arrows, sparkles and the wooden panel.
 */

import { NIMO } from "../../../mobile-learning-flow/landscape/nimo";

export const KITE_ART_ROOT = "/curriculum/game/G5-AREA-MAT-14";

export const KITE_ART = {
	nimoIdle: { file: NIMO.idle, ready: true },
	nimoCheer: { file: NIMO.cheer, ready: true },
	nimoThink: { file: NIMO.think, ready: true },
	/** The village playground behind all three games. */
	bgPlayground: { file: "bg-playground.webp", ready: true },
	/** Nimo holding the kite's reel, looking up. */
	nimoKite: { file: "nimo-kite.webp", ready: true },
	/** Nimo running, side view facing right (turned round for west). */
	nimoRun: { file: "nimo-run.webp", ready: true },
	kite: { file: "kite.webp", ready: true },
	/** The wind wheel without its pointer, and the pointer that turns on it. */
	windWheel: { file: "wind-wheel.webp", ready: true },
	wheelPointer: { file: "wheel-pointer.webp", ready: true },
	placeDagoba: { file: "place-dagoba.webp", ready: true },
	placeMangoTree: { file: "place-mango-tree.webp", ready: true },
	placeHouse: { file: "place-house.webp", ready: true },
	placeSchool: { file: "place-school.webp", ready: true },
	placeShop: { file: "place-shop.webp", ready: true },
	placeGate: { file: "place-gate.webp", ready: true },
	placeCoconutTree: { file: "place-coconut-tree.webp", ready: true },
	placePostOffice: { file: "place-post-office.webp", ready: true },
	compassRose: { file: "kit/compass-rose.png", ready: true },
	marker: { file: "kit/marker.png", ready: true },
	cloud1: { file: "kit/cloud-1.png", ready: true },
	cloud2: { file: "kit/cloud-2.png", ready: true },
	handSwipe: { file: "kit/hand-swipe.png", ready: true },
	handTurn: { file: "kit/hand-turn.png", ready: true },
	arrow: { file: "kit/arrow.png", ready: true },
	sparkle: { file: "kit/sparkle.png", ready: true },
	starBurst: { file: "kit/star-burst.png", ready: true },
} as const satisfies Record<string, { file: string; ready: boolean }>;

export type KiteArtKey = keyof typeof KITE_ART;

export function kiteArtUrl(key: KiteArtKey): string {
	const file: string = KITE_ART[key].file;
	return file.startsWith("/") ? file : `${KITE_ART_ROOT}/${file}`;
}

export function kiteArtReady(key: KiteArtKey): boolean {
	return KITE_ART[key].ready;
}

export const PLACE_ART: Record<string, KiteArtKey> = {
	dagoba: "placeDagoba",
	mango_tree: "placeMangoTree",
	house: "placeHouse",
	school: "placeSchool",
	shop: "placeShop",
	gate: "placeGate",
	coconut_tree: "placeCoconutTree",
	post_office: "placePostOffice",
};

/** One flag colour per ask, in the order Nimo asks. */
export const FLAG_COLOURS = [
	"red",
	"blue",
	"yellow",
	"green",
	"purple",
	"orange",
	"teal",
	"pink",
] as const;

export const flagUrl = (colour: string) =>
	`${KITE_ART_ROOT}/kit/flag-${colour}.png`;
