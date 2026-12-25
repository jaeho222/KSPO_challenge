import { minutes } from "./format.ts";
import type { Board } from "./types";

export type Class = Board["classes"][number];
export type Lane = { sport: string; total: number; rows: Class[][]; hidden: number };

/** 종목마다 레인 하나. 시간이 겹치는 수업은 레인 안에서 줄을 나누고, 줄이 모자라면 남은 수를 센다. maxRows는 위 레인부터의 줄 수. */
export function toLanes(classes: Class[], maxLanes: number, maxRows: number[]): Lane[] {
  const groups = new Map<string, Class[]>();
  for (const c of classes) groups.set(c.sport, [...(groups.get(c.sport) ?? []), c]);
  return [...groups]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, maxLanes)
    .map(([sport, list], i) => {
      const limit = maxRows[Math.min(i, maxRows.length - 1)];
      const rows: Class[][] = [];
      let hidden = 0;
      for (const c of [...list].sort((a, b) => minutes(a.start_time) - minutes(b.start_time))) {
        const free = rows.find((row) => minutes(row.at(-1)!.end_time) <= minutes(c.start_time));
        if (free) free.push(c);
        else if (rows.length < limit) rows.push([c]);
        else hidden++;
      }
      return { sport, total: list.length, rows, hidden };
    });
}

/** 레인 시간축의 시작과 끝(시). 새벽 6시 전에 시작하는 수업은 드물어 축의 처음에 맞춰 넣는다. */
export function axis(classes: Class[], nowMinute: number | null): [number, number] {
  const from = Math.min(...classes.map((c) => minutes(c.start_time)));
  const to = Math.max(...classes.map((c) => minutes(c.end_time)));
  const start = Math.max(6, Math.floor((nowMinute ?? from) / 60));
  return [Math.min(start, 22), Math.max(Math.ceil(to / 60), Math.min(start, 22) + 2)];
}
