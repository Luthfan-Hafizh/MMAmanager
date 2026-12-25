// How a message looks, by what it's about: its name and its colour family (pages/Inbox.tsx).

import type { Message } from "../model/types";

export const MSG_KIND: Record<Message["kind"], string> = {
  offer: "Fight offer", contract: "Contract", info: "Message", result: "Result", injury: "Medical", training: "Training", sponsor: "Sponsor",
  news: "News", camp: "Camp", money: "Money", client: "Client", weighin: "Weigh-in", ranking: "Rankings", life: "Life", media: "Press", title: "Title",
};

/** The colour family of a message: the banner over it and the bar beside it in the list. */
export const MSG_TONE: Record<Message["kind"], "gold" | "red" | "green" | "blue" | "amber"> = {
  title: "gold", ranking: "gold", result: "red", offer: "red", camp: "red", weighin: "red", contract: "red",
  money: "green", sponsor: "green", media: "blue", news: "blue", info: "blue", client: "blue",
  injury: "amber", life: "amber", training: "amber",
};
