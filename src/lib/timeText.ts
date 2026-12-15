// 出勤時刻の手入力を「HH:MM」（00:00〜23:59）にそろえる道具。
// 1 / 01 / 1:00 / 01:00 / 100 / 0100 / 25:00 / 翌1:00 / 全角 などを受け付ける。

const Z2H: Record<string, string> = { "：": ":", "．": ":", ".": ":", "時": ":", "分": "" };

export function parseTimeText(input: string): string | null {
  let s = input.normalize("NFKC").trim();
  if (!s) return null;
  s = s.replace(/^翌\s*/, "");
  s = s.replace(/[：．.時分]/g, (c) => Z2H[c] ?? c).replace(/\s+/g, "");
  let h: number, m: number;
  let mm: RegExpMatchArray | null;
  if ((mm = s.match(/^(\d{1,2}):(\d{1,2})?$/))) {
    h = Number(mm[1]);
    m = mm[2] ? Number(mm[2]) : 0;
    if (mm[2] && mm[2].length === 1) m = m * 10; // 1:3 → 1:30
  } else if ((mm = s.match(/^(\d{1,2})$/))) {
    h = Number(mm[1]);
    m = 0;
  } else if ((mm = s.match(/^(\d{1,2})(\d{2})$/))) {
    h = Number(mm[1]);
    m = Number(mm[2]);
  } else return null;
  if (h >= 24 && h <= 29) h -= 24; // 25:00 → 翌01:00
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 表示用：切り替え時刻より前は「翌」を付ける */
export function showTimeText(hhmm: string, dayChangeHour: number) {
  if (!hhmm) return "";
  return Number(hhmm.slice(0, 2)) < dayChangeHour ? `翌${hhmm}` : hhmm;
}
