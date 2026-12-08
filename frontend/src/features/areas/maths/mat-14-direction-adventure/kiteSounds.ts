import { createGameAudio } from "../../../mobile-learning-flow/landscape/gameAudio";

/** Every recorded sound of Nimo's Kite Day, with its number of variation files. */
export const kiteSounds = createGameAudio(
	"/curriculum/game/G5-AREA-MAT-14/audio",
	{
		tap: 1,
		turn: 2,
		fly: 1,
		flutter: 2,
		plant: 2,
		wind: 1,
		step: 3,
		collect: 1,
		nudge: 1,
		back: 1,
		pop: 1,
		tangle: 1,
		puzzled: 1,
		hmm: 1,
		sparkle: 1,
		"jingle-kite": 1,
		"jingle-victory": 1,
		"jingle-train": 1,
		"jingle-return": 1,
		"jingle-rest": 1,
	},
);
