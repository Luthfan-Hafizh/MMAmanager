// Every talk and every story line there is.

import type { Arc, Talk } from "./types";
import { COACH } from "./talks/coach";
import { MANAGER } from "./talks/manager";
import { MATCHMAKER } from "./talks/matchmaker";
import { PARTNER } from "./talks/partner";
import { FAMILY } from "./talks/family";
import { REPORTER } from "./talks/reporter";
import { RIVAL } from "./talks/rival";
import { STAFF } from "./talks/staff";
import { AGENCY } from "./talks/agency";
import { MORE } from "./talks/more";
import { KID, KID_ARC } from "./arcs/kid";
import { LIGHTS, LIGHTS_ARC } from "./arcs/lights";
import { PROFILE, PROFILE_ARC } from "./arcs/profile";
import { SHOP, SHOP_ARC } from "./arcs/shop";
import { KNEE, KNEE_ARC } from "./arcs/knee";
import { ROOM, ROOM_ARC } from "./arcs/room";
import { AFTER, AFTER_ARC } from "./arcs/after";
import { AGENCY_ARCS, AGENCY_CHAPTERS } from "./arcs/agency";

export const TALKS: Talk[] = [...COACH, ...MANAGER, ...MATCHMAKER, ...PARTNER, ...FAMILY, ...REPORTER, ...RIVAL, ...STAFF, ...AGENCY, ...MORE, ...KID, ...LIGHTS, ...PROFILE, ...SHOP, ...KNEE, ...ROOM, ...AFTER, ...AGENCY_CHAPTERS];

export const ARCS: Arc[] = [KID_ARC, LIGHTS_ARC, PROFILE_ARC, SHOP_ARC, KNEE_ARC, ROOM_ARC, AFTER_ARC, ...AGENCY_ARCS];
