import { expect, test } from "vitest";
import { arrangement, monitorPlan, sessionFor } from "./monitors";

const shared = [{ id: 1, paused: false, monitor: null }];

test("muda uma tela sem apagar as demais quando o wallpaper é compartilhado", () => {
	expect(monitorPlan(shared, [10, 20], 20, 2)).toEqual([
		{ id: 2, monitor: 20 },
		{ id: 1, monitor: 10 },
	]);
	expect(monitorPlan(shared, [10, 20], 20, null)).toEqual([
		{ id: 1, monitor: 10 },
	]);
});

test("aplica somente na tela escolhida quando as telas são independentes", () => {
	const sessions = [{ id: 1, paused: false, monitor: 10 }];
	expect(monitorPlan(sessions, [10, 20], 20, 2)).toEqual([
		{ id: 2, monitor: 20 },
	]);
	expect(sessionFor(sessions, 10)?.id).toBe(1);
	expect(sessionFor(sessions, 20)).toBeUndefined();
	expect(sessionFor(shared, 20)?.id).toBe(1);
});

test("posiciona as telas em escala, inclusive com coordenadas negativas", () => {
	const base = { name: "", scale: 1, height: 100, width: 100 };
	const { ratio, boxes } = arrangement([
		{ ...base, id: 1, x: 0, y: 0 },
		{ ...base, id: 2, x: -100, y: 0 },
	]);
	expect(ratio).toBe(2);
	expect(boxes.map((box) => box.left)).toEqual([50, 0]);
});
