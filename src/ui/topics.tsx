// A topic's mark and colour, the same wherever it turns up: the menu, the calendar, the messages,
// Today (career/agenda.ts says what belongs to which).

import type { CSSProperties, ReactNode } from "react";
import type { Topic } from "../career/agenda";
import { Icons } from "./icons";

const ICON: Record<Topic, () => ReactNode> = { fight: Icons.glove, camp: Icons.camp, body: Icons.medkit, people: Icons.chat, press: Icons.mic, money: Icons.briefcase, sport: Icons.trophy };

export const topicVar = (t: Topic): CSSProperties => ({ "--t": `var(--t-${t})` }) as CSSProperties;

/** The topic's mark in the cage's shape; `icon` for something more exact than the topic's own. */
export function TopicMark({ topic, icon, size }: { topic: Topic; icon?: ReactNode; size?: "sm" }) {
  return <span className={`tpm${size ? ` ${size}` : ""}`} style={topicVar(topic)} aria-hidden="true">{icon ?? ICON[topic]()}</span>;
}

/** The dot a day has for a topic. */
export const TopicDot = ({ topic, faint }: { topic: Topic; faint?: boolean }) => <i className={`td-dot${faint ? " faint" : ""}`} style={topicVar(topic)} aria-hidden="true" />;
