import { expect, test } from "vitest";
import { timecode, timelineTimes } from "./Timeline";

test("amostra toda a duração sem buscar exatamente no fim da mídia", () => {
	const samples = timelineTimes(4000);
	expect(samples).toHaveLength(8);
	expect(samples[0]).toBe(0);
	expect(samples.at(-1)).toBe(3999);
	expect(samples).toEqual([...samples].sort((a, b) => a - b));
	expect(timelineTimes(3)).toEqual([0, 1, 2]);
	expect(timelineTimes(1)).toEqual([0]);
	expect(timecode(62405)).toBe("1:02.405");
});
