"use client";
import { askConfirm } from "@/lib/askConfirm";
import { useCallback, useEffect, useRef, useState } from "react";
import { copyWeekTo, saveWeek, type Cell } from "./actions";
import { parseTimeText, showTimeText } from "@/lib/timeText";

type Props = {
  /** 週表示のときだけ渡す（週まるごとコピーが使えるようになる） */
  monday?: string;
  dates: { date: string; label: string; isToday: boolean }[];
  casts: { id: number; name: string }[];
  initial: Cell[];
  dayChangeHour: number;
};

type Clip = { start: string; end: string; off: boolean; from: string };

const key = (castId: number, date: string) => `${castId}_${date}`;
const DAY_CLIP = "orbit.schedule.dayClip";
const WEEK_CLIP = "orbit.schedule.weekClip";
const AUTOSAVE_MS = 800;

function readStore<T>(k: string): T | null {
  try {
    const v = sessionStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function writeStore(k: string, v: unknown) {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

function mdLabel(date: string) {
  const d = new Date(date + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 開始・終了がそろっている／休み／空 のときだけ保存できる */
const savable = (c: Cell) => c.off || (!c.start && !c.end) || (!!c.start && !!c.end);

/** 時刻の手入力欄。入力を確定（フォーカスを外す・Enter）すると HH:MM に直す */
function TimeBox({ value, dayChangeHour, onCommit, label }: { value: string; dayChangeHour: number; onCommit: (v: string) => void; label: string }) {
  const [text, setText] = useState(showTimeText(value, dayChangeHour));
  const [bad, setBad] = useState(false);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) {
      setText(showTimeText(value, dayChangeHour));
      setBad(false);
    }
  }, [value, dayChangeHour]);
  const commit = () => {
    const raw = text.trim();
    if (!raw) {
      setBad(false);
      if (value) onCommit("");
      return;
    }
    const v = parseTimeText(raw);
    if (!v) {
      setBad(true);
      return;
    }
    setBad(false);
    setText(showTimeText(v, dayChangeHour));
    if (v !== value) onCommit(v);
  };
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      placeholder="--:--"
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        setBad(false);
      }}
      onBlur={() => {
        focused.current = false;
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(showTimeText(value, dayChangeHour));
          setBad(false);
          e.currentTarget.blur();
        }
      }}
      className={`input w-full px-2 py-1 text-center text-xs tabular-nums ${bad ? "border-rose-500 text-rose-300" : ""}`}
      title={bad ? "時刻として読めません（例：11:00、1:00、130、25:00）" : "例：11:00、1:00（＝翌01:00）、130、25:00"}
    />
  );
}

export function WeekGrid({ monday, dates, casts, initial, dayChangeHour }: Props) {
  const [cells, setCells] = useState<Record<string, Cell>>(() => Object.fromEntries(initial.map((c) => [key(c.castId, c.date), c])));
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "error" | "info"; text: string }>({ kind: "idle", text: "" });
  const [dayClip, setDayClip] = useState<Clip | null>(null);
  const [weekClip, setWeekClip] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const cellsRef = useRef(cells);
  cellsRef.current = cells;
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    setDayClip(readStore<Clip>(DAY_CLIP));
    setWeekClip(readStore<string>(WEEK_CLIP));
  }, []);

  const get = (castId: number, date: string): Cell => cells[key(castId, date)] ?? { castId, date, start: "", end: "", off: false };
  const set = (c: Cell) => {
    const k = key(c.castId, c.date);
    setCells((p) => ({ ...p, [k]: c }));
    setDirty((p) => new Set(p).add(k));
  };

  // ── 自動保存：最後の変更から少し待って、そろった分だけ保存する
  const flush = useCallback(() => {
    const ready = [...dirty].filter((k) => cellsRef.current[k] && savable(cellsRef.current[k]));
    if (!ready.length) return;
    const batch = ready.map((k) => cellsRef.current[k]);
    const sent = new Map(batch.map((c) => [key(c.castId, c.date), JSON.stringify(c)]));
    setStatus({ kind: "saving", text: "保存中…" });
    saving.current = saving.current.then(async () => {
      try {
        await saveWeek(batch);
        // 送ったあとに変わっていなければ「保存済み」に
        setDirty((p) => {
          const n = new Set(p);
          for (const [k, v] of sent) if (JSON.stringify(cellsRef.current[k]) === v) n.delete(k);
          return n;
        });
        setStatus({ kind: "saved", text: `保存しました（${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}）` });
      } catch {
        setStatus({ kind: "error", text: "保存できませんでした。通信を確認して、もう一度入力してください" });
      }
    });
  }, [dirty]);

  useEffect(() => {
    if (!dirty.size) return;
    const t = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [cells, dirty, flush]);

  // ページを離れる・隠れるときは、待たずにすぐ保存する（離れるのを止める確認は出さない）
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const h = () => flushRef.current();
    window.addEventListener("pagehide", h);
    document.addEventListener("visibilitychange", h);
    return () => {
      window.removeEventListener("pagehide", h);
      document.removeEventListener("visibilitychange", h);
      h();
    };
  }, []);

  const incomplete = [...dirty].filter((k) => cells[k] && !savable(cells[k])).length;

  const counts = dates.map((d) => casts.filter((c) => {
    const x = get(c.id, d.date);
    return !x.off && x.start && x.end;
  }).length);

  // ── 1日のコピー・貼り付け
  const copyDay = (x: Cell, name: string) => {
    const clip: Clip = { start: x.start, end: x.end, off: x.off, from: `${name} ${mdLabel(x.date)}` };
    setDayClip(clip);
    writeStore(DAY_CLIP, clip);
    setStatus({ kind: "info", text: `${clip.from} の出勤をコピーしました。貼りたい日の「貼る」を押してください` });
  };
  const pasteDay = (x: Cell) => {
    if (!dayClip) return;
    set({ ...x, start: dayClip.off ? "" : dayClip.start, end: dayClip.off ? "" : dayClip.end, off: dayClip.off });
  };
  const clipText = dayClip ? (dayClip.off ? "休み" : dayClip.start ? `${showTimeText(dayClip.start, dayChangeHour)}〜${showTimeText(dayClip.end, dayChangeHour)}` : "空欄") : "";

  // ── 週まるごとコピー・貼り付け
  const copyWeek = () => {
    if (!monday) return;
    if (dirty.size) flush();
    setWeekClip(monday);
    writeStore(WEEK_CLIP, monday);
    setStatus({ kind: "info", text: `${mdLabel(monday)}〜${mdLabel(dates[dates.length - 1].date)} の週をコピーしました。貼りたい週へ移動して「この週に貼り付け」を押してください` });
  };
  const pasteWeek = async () => {
    if (!monday || !weekClip || weekClip === monday) return;
    if (!(await askConfirm(`${mdLabel(weekClip)}の週（全員分）を、この週（${mdLabel(monday)}〜${mdLabel(dates[dates.length - 1].date)}）に貼り付けます。\nこの週にすでに入っている出勤は、コピー元と同じ内容に置き換わります。よろしいですか？`, { ok: "貼り付ける" }))) return;
    setPasting(true);
    await saving.current;
    try {
      const r = await copyWeekTo(weekClip, monday);
      if (!r.ok) {
        setStatus({ kind: "error", text: r.message });
        return;
      }
      setCells(Object.fromEntries(r.cells.map((c) => [key(c.castId, c.date), c])));
      setDirty(new Set());
      setStatus({ kind: "saved", text: `${mdLabel(weekClip)}の週を貼り付けて保存しました（${r.cells.length}件）` });
    } catch {
      setStatus({ kind: "error", text: "貼り付けできませんでした。もう一度お試しください" });
    } finally {
      setPasting(false);
    }
  };

  const statusColor = { idle: "", saving: "text-zinc-400", saved: "text-emerald-300", error: "text-rose-300", info: "text-amber-300" }[status.kind];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {monday && <button className="btn" onClick={copyWeek}>この週をコピー</button>}
        {monday && weekClip && weekClip !== monday && (
          <button className="btn" onClick={pasteWeek} disabled={pasting}>
            {pasting ? "貼り付け中…" : `この週に貼り付け（${mdLabel(weekClip)}の週）`}
          </button>
        )}
        {dayClip && (
          <span className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300">
            コピー中：{dayClip.from}（{clipText}）
            <button
              className="text-zinc-500 hover:text-zinc-200"
              onClick={() => {
                setDayClip(null);
                try { sessionStorage.removeItem(DAY_CLIP); } catch {}
              }}
            >
              やめる
            </button>
          </span>
        )}
        <span className={`ml-auto text-sm ${statusColor}`} aria-live="polite">
          {incomplete > 0 && status.kind !== "saving" ? `開始と終了の両方を入れると保存されます（${incomplete}件）` : status.text || "入力すると自動で保存されます"}
        </span>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[1040px] text-sm">
          <thead>
            <tr>
              <th className="th sticky left-0 z-10 bg-zinc-900 w-32">名前</th>
              {dates.map((d, i) => (
                <th key={d.date} className={`th text-center ${d.isToday ? "text-violet-300" : ""}`}>
                  {d.label}
                  <div className="text-[11px] font-normal text-zinc-500">{counts[i]}名</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {casts.map((c) => (
              <tr key={c.id}>
                <td className="td sticky left-0 z-10 bg-zinc-900 font-medium">{c.name}</td>
                {dates.map((d) => {
                  const x = get(c.id, d.date);
                  const k = key(c.id, d.date);
                  const pend = dirty.has(k);
                  const tools = (
                    <div className="mt-1 flex justify-between gap-1 text-[11px]">
                      <button className="text-zinc-500 hover:text-zinc-200" onClick={() => copyDay(x, c.name)} title="この日の出勤をコピー">
                        コピー
                      </button>
                      {dayClip && (
                        <button className="font-bold text-violet-300 hover:text-violet-200" onClick={() => pasteDay(x)} title={`${dayClip.from}（${clipText}）を貼る`}>
                          貼る
                        </button>
                      )}
                    </div>
                  );
                  return (
                    <td key={d.date} className={`td align-top ${pend ? "bg-violet-950/40" : ""} ${d.isToday ? "bg-zinc-800/40" : ""}`}>
                      {x.off ? (
                        <>
                          <button className="w-full rounded bg-zinc-800 py-1 text-xs text-zinc-400" onClick={() => set({ ...x, off: false })} title="押すと休みを外します">
                            休み
                          </button>
                          {tools}
                        </>
                      ) : (
                        <div className="space-y-1">
                          <TimeBox label={`${c.name} ${d.label} 開始`} value={x.start} dayChangeHour={dayChangeHour} onCommit={(v) => set({ ...x, start: v })} />
                          <TimeBox label={`${c.name} ${d.label} 終了`} value={x.end} dayChangeHour={dayChangeHour} onCommit={(v) => set({ ...x, end: v })} />
                          <div className="flex gap-1">
                            <button className="flex-1 rounded text-[11px] text-zinc-500 hover:text-zinc-300" onClick={() => set({ ...x, off: true, start: "", end: "" })}>
                              休み
                            </button>
                            {(x.start || x.end) && (
                              <button className="flex-1 rounded text-[11px] text-zinc-500 hover:text-zinc-300" onClick={() => set({ ...x, start: "", end: "" })}>
                                消す
                              </button>
                            )}
                          </div>
                          {tools}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        時刻は数字で入力できます（例：11:00／1100／11）。{dayChangeHour}:00より前の時刻（1:00・01:00・25:00など）は「翌」が付き、次の日の深夜として扱います。
      </p>
    </>
  );
}
