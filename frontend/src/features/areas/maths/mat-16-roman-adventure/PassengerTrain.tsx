import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { Art, NimoSays, RomanSign } from "./trainParts";
import {
	countResponse,
	shown,
	signChoices,
	type TrainTask,
	toRoman,
} from "./trainRules";
import { trainSounds } from "./trainSounds";

type BoardProps = {
	task: TrainTask;
	demo?: boolean;
	hint?: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onResponse(response: ConstructedResponse | null): void;
};

/**
 * බෝගි ගණන් කරමු! Little animal friends wait on the platform. The child helps them into the
 * carriage one by one (tap a friend in the carriage to help it back out), then hangs the carriage's
 * sign: the numeral for how many are on board.
 */
export function PassengerTrain({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const friends = Array.from({ length: task.quantity }, (_, at) => at);
	const [aboard, setAboard] = useState<number[]>(() => (demo ? friends : []));
	const [sign, setSign] = useState<string | null>(() =>
		demo ? toRoman(task.quantity) : null,
	);
	const [revisions, setRevisions] = useState(0);
	const choices = signChoices(task.quantity);

	useEffect(() => {
		onResponse(
			demo || aboard.length === 0 || !sign
				? null
				: countResponse(task, aboard, sign, revisions),
		);
	}, [demo, aboard, sign, task, revisions, onResponse]);

	const board = (friend: number) => {
		if (demo) return;
		evidence.note("move");
		if (aboard.includes(friend)) {
			trainSounds.play("back");
			setRevisions((count) => count + 1);
			setAboard(aboard.filter((at) => at !== friend));
		} else {
			trainSounds.play("hop");
			setAboard([...aboard, friend]);
		}
	};
	const hang = (roman: string) => {
		if (demo) return;
		evidence.note("move");
		trainSounds.play("sign");
		setSign(roman);
	};

	const everyone = aboard.length === task.quantity;
	const said = demo
		? `යාළුවෝ ${task.quantity} දෙනයි. ${task.quantity}ට රෝම අංකය ${shown(toRoman(task.quantity))}!`
		: aboard.length === 0
			? "යාළුවෝ එක්කෙනා බැගින් බෝගියට නග්ගමු!"
			: !everyone
				? "තව යාළුවෝ ඉන්නවා! හැමෝම නග්ගමු."
				: sign
					? "පුවරුව එල්ලුවා! හරිද බලමු."
					: "දැන් කී දෙනෙක් ඉන්නවද? හරි පුවරුව එල්ලමු!";

	return (
		<div
			className="passenger-train train-board"
			data-demo={demo || undefined}
			data-done={(everyone && sign !== null) || undefined}
		>
			<NimoSays mood={everyone && sign ? "cheer" : "idle"}>{said}</NimoSays>
			<div className="carriage-row">
				<Art art="carriage" className="carriage-art" />
				<Art art="engine" className="carriage-engine" />
				<div
					className="carriage-seats"
					data-many={friends.length > 5 || undefined}
				>
					{aboard.map((friend) => (
						<button
							key={friend}
							type="button"
							className="seat-friend"
							disabled={demo}
							aria-label={`යාළුවා ${friend + 1} බස්සමු`}
							onClick={() => board(friend)}
						>
							{task.emoji}
						</button>
					))}
				</div>
				<span className="carriage-plate">
					{sign ? <RomanSign text={shown(sign)} /> : null}
				</span>
			</div>
			<div className="platform">
				{friends.map((friend) =>
					aboard.includes(friend) ? (
						<span key={friend} className="platform-gap" />
					) : (
						<button
							key={friend}
							type="button"
							className="platform-friend"
							data-ghost={
								(hint &&
									friend === friends.find((at) => !aboard.includes(at))) ||
								undefined
							}
							disabled={demo}
							aria-label={`යාළුවා ${friend + 1}`}
							onClick={() => board(friend)}
						>
							{task.emoji}
						</button>
					),
				)}
			</div>
			{!demo && (
				<div className="sign-choices">
					{choices.map((roman) => (
						<button
							key={roman}
							type="button"
							className="sign-choice"
							data-chosen={sign === roman || undefined}
							data-ghost={
								(hint &&
									everyone &&
									!sign &&
									roman === toRoman(task.quantity)) ||
								undefined
							}
							aria-label={`පුවරුව ${shown(roman)}`}
							onClick={() => hang(roman)}
						>
							<RomanSign text={shown(roman)} />
						</button>
					))}
				</div>
			)}
		</div>
	);
}
