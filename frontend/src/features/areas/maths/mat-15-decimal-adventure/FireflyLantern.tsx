import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { Art, NimoSays, TenthsCard, useTenthsBoard } from "./lightParts";
import { decimalText, type LightTask } from "./lightRules";

type BoardProps = {
	task: LightTask;
	demo?: boolean;
	hint?: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onResponse(response: ConstructedResponse | null): void;
};

const BOXES = Array.from({ length: 10 }, (_, at) => at);

/**
 * පුංචි එළි කොටු පුරවමු! A wooden lantern board with ten equal glass boxes and ten fireflies
 * waiting beside it. Tap a box and a firefly flies in and lights it; tap it again and the firefly
 * flies back out. The card counts the lit boxes out of ten.
 */
export function FireflyLantern({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const board = useTenthsBoard(task, { demo, evidence, onResponse });
	const count = board.lit.length;
	const said = demo
		? `කොටු දහයෙන් ${board.target}ක් පත්තුයි. ඒ ${decimalText(board.target)}!`
		: count === 0
			? task.kind === "read" && board.reading
				? "මේ කියවීමට කණාමැදිරියෝ කීයක් ඕනද?"
				: "කණාමැදිරියෙක් කොටුවකට දාමු!"
			: task.kind === "read" && !board.reading
				? "හැම කියවීමක්ම ගැළපුවා!"
				: `දැන් කොටු ${count}ක් පත්තු වෙලා! ${decimalText(count)}`;
	const free = BOXES.filter((at) => at >= count);
	const nextGhost =
		hint && count < board.target
			? (BOXES.find((at) => !board.lit.includes(at)) ?? null)
			: null;

	return (
		<div
			className="firefly-lantern light-board"
			data-demo={demo || undefined}
			data-done={board.done || undefined}
		>
			<NimoSays mood={count > 0 && count === board.target ? "cheer" : "idle"}>
				{said}
			</NimoSays>
			<Art art="lanternBoard" className="lantern-board-art" />
			<div className="lantern-boxes">
				{BOXES.map((box) => {
					const on = board.lit.includes(box);
					return (
						<button
							key={box}
							type="button"
							className="lantern-box"
							data-lit={on || undefined}
							data-ghost={nextGhost === box || undefined}
							disabled={demo}
							aria-label={`කොටුව ${box + 1}`}
							onClick={() => board.toggle(box)}
						>
							<Art
								art={on ? "boxLit" : "boxDark"}
								className="lantern-box-art"
							/>
							{on && <Art art="firefly" className="box-firefly" />}
						</button>
					);
				})}
			</div>
			<div className="free-fireflies" aria-hidden="true">
				{free.map((at) => (
					<span
						key={at}
						className="free-firefly"
						data-side={at % 2 ? "right" : "left"}
					>
						<Art art="firefly" className="free-firefly-art" />
					</span>
				))}
			</div>
			<TenthsCard task={task} board={board} hint={hint} demo={demo} />
		</div>
	);
}
