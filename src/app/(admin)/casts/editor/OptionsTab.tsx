"use client";
import { useEffect, useState, useTransition } from "react";
import type { CastInput, PersonalOption } from "../types";
import { loadOfficialCastOptions, loadOfficialOptions } from "./optionActions";
import { Card } from "./ui";

type Props = {
  v: CastInput;
  set: <K extends keyof CastInput>(k: K, val: CastInput[K]) => void;
  castId: number | null;
};
type Opt = { id: number; name: string; price: number; priceMode: string };

const MARKS = [
  { mark: "◉", label: "得意" },
  { mark: "◯", label: "OK" },
  { mark: "▲", label: "要相談" },
  { mark: "×", label: "NG" },
  { mark: "", label: "未選択", show: "-" },
] as const;
const PERSONAL_MAX = 20;

const yen = (o: Opt) => (o.priceMode === "ask" ? "ASK" : `¥${o.price.toLocaleString("ja-JP")}${o.priceMode === "from" ? "〜" : ""}`);

export function OptionsTab({ v, set, castId }: Props) {
  const [opts, setOpts] = useState<Opt[] | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    loadOfficialOptions().then((r) => {
      if (!alive) return;
      if (r.ok) setOpts(r.items);
      else {
        setOpts([]);
        setErr(r.message);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const marks = v.optionMarks ?? {};
  const personal = v.personalOptions ?? [];
  const managed = v.optionMarks !== null || v.personalOptions !== null;

  const setMark = (id: number, mark: string) => {
    const n = { ...marks };
    if (mark) n[String(id)] = mark;
    else delete n[String(id)];
    set("optionMarks", n);
    if (v.personalOptions === null) set("personalOptions", []);
  };
  const setAll = (mark: string) => {
    if (!opts) return;
    set("optionMarks", mark ? Object.fromEntries(opts.map((o) => [String(o.id), mark])) : {});
    if (v.personalOptions === null) set("personalOptions", []);
  };
  const setPersonal = (list: PersonalOption[]) => {
    set("personalOptions", list);
    if (v.optionMarks === null) set("optionMarks", {});
  };
  const updP = (i: number, k: keyof PersonalOption, x: string) => setPersonal(personal.map((r, j) => (j === i ? { ...r, [k]: x } : r)));

  const loadFromSite = () =>
    start(async () => {
      if (!castId) return;
      const r = await loadOfficialCastOptions(castId);
      if (!r.ok) {
        setNote(r.message);
        return;
      }
      set("optionMarks", r.optionMarks ?? {});
      set("personalOptions", r.personalOptions ?? []);
      setNote("公式サイトの設定を読み込みました。「保存」を押すとORBITに残ります");
    });

  return (
    <div className="space-y-5">
      <Card
        title="可能オプション（公式サイト）"
        right={
          castId ? (
            <button type="button" className="btn px-3 py-1 text-xs" onClick={loadFromSite} disabled={pending}>
              {pending ? "読み込み中…" : "公式サイトの設定を読み込む"}
            </button>
          ) : null
        }
      >
        <p className="mb-3 text-xs text-zinc-400">
          公式サイトの料金システムにあるオプションごとに選びます。保存すると公式サイトのプロフィールに表示されます。
          {MARKS.map((m) => (
            <span key={m.label} className="ml-2 whitespace-nowrap">
              {"show" in m ? m.show : m.mark} {m.label}
            </span>
          ))}
        </p>
        {!managed && (
          <p className="mb-3 rounded-md bg-amber-950/40 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-900">
            まだORBITでは設定していません。このままなら公式サイト側の設定はそのまま残ります。選ぶか「公式サイトの設定を読み込む」を押すと、以後はORBITの内容が公式サイトに送られます。
          </p>
        )}
        {note && <p className="mb-3 text-xs text-emerald-300">{note}</p>}
        {opts === null ? (
          <p className="text-sm text-zinc-400">公式サイトからオプション一覧を読み込んでいます…</p>
        ) : err ? (
          <p className="text-sm text-rose-300">{err}</p>
        ) : opts.length === 0 ? (
          <p className="text-sm text-zinc-400">公式サイトにオプションが登録されていません（公式サイトの料金システムで登録します）。</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              まとめて：
              {MARKS.map((m) => (
                <button key={m.label} type="button" className="btn px-3 py-1 text-xs" onClick={() => setAll(m.mark)}>
                  すべて{"show" in m ? "未選択" : m.mark}
                </button>
              ))}
            </div>
            <ul className="grid gap-x-6 divide-y divide-zinc-800 border-t border-zinc-800 lg:grid-cols-2 lg:divide-y-0">
              {opts.map((o) => {
                const cur = marks[String(o.id)] ?? "";
                return (
                  <li key={o.id} className="flex items-center justify-between gap-3 border-zinc-800 py-2 lg:border-b">
                    <span className="min-w-0 text-sm">
                      <b className="font-bold">{o.name}</b>
                      <span className="ml-2 text-xs text-zinc-400">{yen(o)}</span>
                    </span>
                    <span className="flex shrink-0 gap-1" role="radiogroup" aria-label={`${o.name}の対応`}>
                      {MARKS.map((m) => {
                        const on = cur === m.mark;
                        return (
                          <button
                            key={m.label}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            title={m.label}
                            onClick={() => setMark(o.id, m.mark)}
                            className={`h-9 w-9 rounded-md text-sm ring-1 ${on ? "bg-violet-600 text-white ring-violet-500" : "bg-zinc-900 text-zinc-300 ring-zinc-700 hover:ring-violet-400"}`}
                          >
                            {"show" in m ? m.show : m.mark}
                          </button>
                        );
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <Card title="個人オプション（公式サイト）">
        <p className="mb-3 text-xs text-zinc-400">この子だけが対応できるオプションです。入力があれば、公式サイトのプロフィールに「個人オプション」として表示されます（最大{PERSONAL_MAX}件）。</p>
        <div className="space-y-2">
          {personal.map((r, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[2fr_1fr_2fr_auto]">
              <input className="input" placeholder="オプション名" value={r.name} maxLength={40} onChange={(e) => updP(i, "name", e.target.value)} aria-label={`個人オプション${i + 1} 名前`} />
              <input className="input" placeholder="料金（例：3300）" value={r.price} maxLength={20} onChange={(e) => updP(i, "price", e.target.value)} aria-label={`個人オプション${i + 1} 料金`} />
              <input className="input" placeholder="補足（例：体調により不可の場合あり）" value={r.note} maxLength={60} onChange={(e) => updP(i, "note", e.target.value)} aria-label={`個人オプション${i + 1} 補足`} />
              <button type="button" className="btn text-xs" onClick={() => setPersonal(personal.filter((_, j) => j !== i))}>
                削除
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn mt-3" disabled={personal.length >= PERSONAL_MAX} onClick={() => setPersonal([...personal, { name: "", price: "", note: "" }])}>
          ＋ 個人オプションを追加
        </button>
      </Card>
    </div>
  );
}
