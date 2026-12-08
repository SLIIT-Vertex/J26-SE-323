/**
 * Art for Nimo's Light Garden. A file is used only when `ready` is true; until then the games draw a
 * placeholder shape in its place. Paths starting with "/" are shared art (Nimo); `kit/` holds the
 * open-licence (CC0) pieces: glass boxes, chips, sparkles, a hand prompt, grass and vines, clouds,
 * a round button and the wooden panel.
 */

import { NIMO } from "../../../mobile-learning-flow/landscape/nimo";

export const LIGHT_ART_ROOT = "/curriculum/game/G5-AREA-MAT-15";

export const LIGHT_ART = {
	nimoIdle: { file: NIMO.idle, ready: true },
	nimoCheer: { file: NIMO.cheer, ready: true },
	nimoThink: { file: NIMO.think, ready: true },
	nimoRun: { file: NIMO.run, ready: true },
	/** The garden at night behind all three games. */
	bgGarden: { file: "bg-garden.webp", ready: true },
	/** A round stepping stone, dark and glowing. */
	stoneDark: { file: "stone-dark.webp", ready: true },
	stoneLit: { file: "stone-lit.webp", ready: true },
	/** A little glowing firefly (the counters). */
	firefly: { file: "firefly.webp", ready: true },
	/** The lantern wheel's ring and stand; the ten parts inside are drawn by the game. */
	lanternWheel: { file: "lantern-wheel.webp", ready: true },
	/** The wooden lantern board; its ten glass boxes are drawn by the game. */
	lanternBoard: { file: "lantern-board.webp", ready: true },
	boxDark: { file: "kit/box-dark.png", ready: true },
	boxLit: { file: "kit/box-lit.png", ready: true },
	chipRed: { file: "kit/chip-red.png", ready: true },
	chipBlue: { file: "kit/chip-blue.png", ready: true },
	chipGreen: { file: "kit/chip-green.png", ready: true },
	twinkle: { file: "kit/twinkle.png", ready: true },
	sparkle: { file: "kit/sparkle.png", ready: true },
	starBurst: { file: "kit/star-burst.png", ready: true },
	handHold: { file: "kit/hand-hold.png", ready: true },
	handTap: { file: "kit/hand-tap.png", ready: true },
	grass: { file: "kit/grass.png", ready: true },
	vine: { file: "kit/vine.png", ready: true },
	cloud1: { file: "kit/cloud-1.png", ready: true },
	cloud2: { file: "kit/cloud-2.png", ready: true },
} as const satisfies Record<string, { file: string; ready: boolean }>;

export type LightArtKey = keyof typeof LIGHT_ART;

export function lightArtUrl(key: LightArtKey): string {
	const file: string = LIGHT_ART[key].file;
	return file.startsWith("/") ? file : `${LIGHT_ART_ROOT}/${file}`;
}

export function lightArtReady(key: LightArtKey): boolean {
	return LIGHT_ART[key].ready;
}

/** The chip for each bottom-of-fraction choice. */
export const CHIP_ART: Record<number, LightArtKey> = {
	1: "chipRed",
	10: "chipBlue",
	100: "chipGreen",
};
