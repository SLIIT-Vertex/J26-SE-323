import { createGameAudio } from "../../../mobile-learning-flow/landscape/gameAudio";

/** Every recorded sound of Nimo's Light Garden, with its number of variation files. */
export const lightSounds = createGameAudio(
	"/curriculum/game/G5-AREA-MAT-15/audio",
	{
		tap: 1,
		charge: 2,
		jump: 1,
		land: 2,
		light: 3,
		dim: 1,
		flutter: 1,
		chip: 1,
		ding: 1,
		nudge: 1,
		spin: 1,
		pop: 1,
		puzzled: 1,
		hmm: 1,
		sparkle: 1,
		"jingle-garden": 1,
		"jingle-victory": 1,
		"jingle-train": 1,
		"jingle-return": 1,
		"jingle-rest": 1,
	},
);
