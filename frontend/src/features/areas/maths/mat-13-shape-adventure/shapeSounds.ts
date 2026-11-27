import { createGameAudio } from "../../../mobile-learning-flow/landscape/gameAudio";

/** Every recorded sound of Nimo's Sandcastle, with its number of variation files. */
export const sandSounds = createGameAudio(
	"/curriculum/game/G5-AREA-MAT-13/audio",
	{
		tap: 1,
		key: 2,
		pick: 1,
		place: 2,
		fold: 2,
		stamp: 2,
		bubble: 1,
		roll: 1,
		ding: 1,
		snip: 1,
		exchange: 1,
		pop: 1,
		wobble: 1,
		back: 1,
		puzzled: 1,
		hmm: 1,
		sparkle: 1,
		"jingle-castle": 1,
		"jingle-victory": 1,
		"jingle-train": 1,
		"jingle-return": 1,
		"jingle-rest": 1,
	},
);
