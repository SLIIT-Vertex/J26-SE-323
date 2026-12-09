import { createGameAudio } from "../../../mobile-learning-flow/landscape/gameAudio";

/** Every recorded sound of Nimo's Toy Railway, with its number of variation files. */
export const trainSounds = createGameAudio(
	"/curriculum/game/G5-AREA-MAT-16/audio",
	{
		tap: 1,
		lever: 1,
		chug: 2,
		whistle: 1,
		arrive: 1,
		tile: 2,
		back: 1,
		stamp: 1,
		wheel: 1,
		hop: 1,
		sign: 1,
		nudge: 1,
		pop: 1,
		puzzled: 1,
		hmm: 1,
		sparkle: 1,
		"jingle-train": 1,
		"jingle-victory": 1,
		"jingle-help": 1,
		"jingle-return": 1,
		"jingle-rest": 1,
	},
);
