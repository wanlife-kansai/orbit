"use client";
import { useState, useTransition } from "react";
import { siteName } from "@/lib/sites";
import { savePhotoPriority } from "./actions";

/** 写真を送れるサイト（ORBITから写真の送信に対応済み） */
const PHOTO_READY = new Set(["official"]);

export function PhotoPriority({ sites, initial }: { sites: string[]; initial: Record<string, "site" | "orbit"> }) {
  const [map, setMap] = useState<Record<string, "site" | "orbit">>(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const list = ["official", ...sites.filter((s) => s !== "official")];
  const setOne = (code: string, v: "site" | "orbit") => {
    setMap((m) => ({ ...m, [code]: v }));
    setMsg("");
  };
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">写真の送り方（サイトごと）</h2>
          <p className="mt-1 text-xs text-zinc-400">
            ORBITの女性の写真を各サイトへ送ります。送る枚数は、それぞれのサイトの上限までです。
            <br />
            「サイトを優先」：そのサイトの管理画面で直接登録した写真があるときは、ORBITから送りません（サイトの写真を残します）。
            <br />
            「ORBITを優先」：そのサイトの写真を、ORBITの写真に置き換えます。ORBITに写真が1枚もない女性は送りません。
          </p>
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className="text-sm text-emerald-300">{msg}</span>}
          <button
            className="btn-primary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await savePhotoPriority(map);
                setMsg("保存しました");
              })
            }
          >
            {pending ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-zinc-800 border-y border-zinc-800">
        {list.map((code) => {
          const v = map[code] ?? "site";
          const ready = PHOTO_READY.has(code);
          return (
            <li key={code} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-sm">
                {siteName(code)}
                <span className={`ml-2 rounded px-1.5 py-0.5 text-[11px] ${ready ? "bg-emerald-950/60 text-emerald-300" : "bg-zinc-800 text-zinc-400"}`}>
                  {ready ? "写真の送信：対応" : "写真の送信：準備中"}
                </span>
              </span>
              <span className="flex gap-1" role="radiogroup" aria-label={`${siteName(code)}の写真の優先`}>
                {(
                  [
                    ["site", "サイトを優先"],
                    ["orbit", "ORBITを優先"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={v === val}
                    onClick={() => setOne(code, val)}
                    className={`rounded-md px-3 py-1.5 text-xs ring-1 ${v === val ? "bg-violet-600 text-white ring-violet-500" : "bg-zinc-900 text-zinc-300 ring-zinc-700 hover:ring-violet-400"}`}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
