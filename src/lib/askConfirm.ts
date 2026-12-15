"use client";
// ブラウザ標準の confirm() の代わりに、ページの中に確認ダイアログを出す。
// （Claude の内蔵ブラウザなど、confirm() を自動で「キャンセル」するブラウザでも操作できるように）

export function askConfirm(message: string, opts: { ok?: string; cancel?: string; danger?: boolean } = {}): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const wrap = document.createElement("div");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.className = "fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4";

    const box = document.createElement("div");
    box.className = "card w-full max-w-md space-y-4 p-5 shadow-xl";

    const text = document.createElement("p");
    text.className = "whitespace-pre-wrap text-sm leading-relaxed";
    text.textContent = message;

    const row = document.createElement("div");
    row.className = "flex justify-end gap-2";
    const no = document.createElement("button");
    no.type = "button";
    no.className = "btn";
    no.textContent = opts.cancel ?? "やめる";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.className = opts.danger ? "btn-danger" : "btn-primary";
    yes.textContent = opts.ok ?? "OK";
    row.append(no, yes);
    box.append(text, row);
    wrap.append(box);

    const done = (v: boolean) => {
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      prevFocus?.focus?.();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        done(false);
      } else if (e.key === "Enter" && document.activeElement !== no) {
        e.preventDefault();
        done(true);
      }
    };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    wrap.onclick = (e) => {
      if (e.target === wrap) done(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.body.append(wrap);
    yes.focus();
  });
}
