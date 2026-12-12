// How a message looks, by what it's about: its icon, its name and its colour family. The inbox
// draws its list and its banner with them, Home the decisions that wait (homeparts.tsx).

import type { Message } from "../model/types";
import { Icons } from "./icons";

export const MSG_ICON: Record<Message["kind"], () => JSX.Element> = {
  offer: Icons.glove,
  contract: Icons.contract,
  info: Icons.inbox,
  result: Icons.trophy,
  injury: Icons.medkit,
  training: Icons.training,
  sponsor: Icons.money,
  news: Icons.news,
  camp: Icons.glove,
  money: Icons.money,
  client: Icons.users,
  weighin: Icons.scale,
  ranking: Icons.trophy,
  life: Icons.bolt,
  media: Icons.mic,
  title: Icons.trophy,
};

export const MSG_KIND: Record<Message["kind"], string> = {
  offer: "Fight offer", contract: "Contract", info: "Message", result: "Result", injury: "Medical", training: "Training", sponsor: "Sponsor",
  news: "News", camp: "Camp", money: "Money", client: "Client", weighin: "Weigh-in", ranking: "Rankings", life: "Life", media: "Media", title: "Title",
};

/** The colour family of a message: the banner over it and the bar beside it in the list. */
export const MSG_TONE: Record<Message["kind"], "gold" | "red" | "green" | "blue" | "amber"> = {
  title: "gold", ranking: "gold", result: "red", offer: "red", camp: "red", weighin: "red", contract: "red",
  money: "green", sponsor: "green", media: "blue", news: "blue", info: "blue", client: "blue",
  injury: "amber", life: "amber", training: "amber",
};
