import { expect, test } from "vitest";
import { gifFrameAt, loopPosition, parseGifFrames } from "./GifLoop";

test("seleciona o quadro pelo tempo e reinicia em A ao alcançar B", () => {
	const packet = new ArrayBuffer(12 + 3 * 8);
	const view = new DataView(packet);
	for (const [index, value] of [1, 1, 3].entries()) {
		view.setUint32(index * 4, value, true);
	}
	for (const [index, delay] of [30, 70, 100].entries()) {
		view.setUint32(12 + index * 8, delay, true);
	}
	const { starts, duration } = parseGifFrames(packet);
	expect(starts).toEqual([0, 30, 100]);
	expect(duration).toBe(200);
	expect(gifFrameAt(starts, loopPosition(15, 125, 0))).toBe(0);
	expect(gifFrameAt(starts, loopPosition(15, 125, 15))).toBe(1);
	expect(gifFrameAt(starts, loopPosition(15, 125, 109))).toBe(2);
	expect(gifFrameAt(starts, loopPosition(15, 125, 110))).toBe(0);
	expect(() => parseGifFrames(packet.slice(0, -1))).toThrow();
});
