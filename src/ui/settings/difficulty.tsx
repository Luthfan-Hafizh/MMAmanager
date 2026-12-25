// The four difficulties side by side: what the camp does for you and what the career costs, the one
// in play in heavy ink. A phone shows the chosen one's column alone.

import { DIFFICULTY_NAMES, HELP_ROWS, LEVER_ROWS, type Difficulty } from "../../career/difficulty";

const ALL = Object.keys(DIFFICULTY_NAMES) as Difficulty[];
const cell = (t: string) => (t === "-" ? "Usual" : t.replace(/x(?=\d)/g, "×").replace(/-(?=\d)/g, "−"));

export function DifficultyTable({ now, start }: { now: Difficulty; /** At the start of a career: what the money and the talent are too. */ start?: { k: string; v: Record<Difficulty, string> }[] }) {
  const rows = [...HELP_ROWS, ...(start ?? []), ...LEVER_ROWS];
  return (
    <div className="df-wrap">
      <table className="df">
        <thead><tr><th scope="col"><span className="sr-only">What changes</span></th>{ALL.map((d) => <th key={d} scope="col" className={d === now ? "on" : undefined}>{DIFFICULTY_NAMES[d]}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}><th scope="row">{r.k}</th>{ALL.map((d) => <td key={d} className={d === now ? "on" : undefined}>{cell(r.v[d])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
