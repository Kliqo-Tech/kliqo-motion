import { expect, test } from "vitest";
import { parseLoop } from "./LoopEditor";

test("aceita milissegundos inteiros dentro da duração", () => {
	expect(parseLoop("0", "4000", 4000)).toEqual({ startMs: 0, endMs: 4000 });
	expect(parseLoop("1000", "2501", 4000)).toEqual({
		startMs: 1000,
		endMs: 2501,
	});
});

test("rejeita limites ausentes, invertidos, fracionários e fora da mídia", () => {
	for (const [start, end] of [
		["", "1000"],
		["-1", "1000"],
		["1000", "1000"],
		["1001", "1000"],
		["1.5", "1000"],
		["1", "4001"],
	]) {
		expect(parseLoop(start, end, 4000)).toBeUndefined();
	}
});
