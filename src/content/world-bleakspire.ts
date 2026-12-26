/** Player-safe Bleakspire layout copy. Aphantasia-first. No DM keys. */

export const WORLD_WHERE_WE_ARE =
  "The Company is posted at Bleakspire, a walled city on a cold coast. The keep in the Fortress is headquarters. Two charts sit below: the city inside its walls, and the first ring of 6-mile hexes around it. North is at the top of both.";

export const CITY_MAP_SRC = "/images/maps/bleakspire-city.png";
export const FIRST_RING_MAP_SRC = "/images/maps/bleakspire-first-ring.png";

export const CITY_MAP_ALT = "Bleakspire city map, north at the top";
export const FIRST_RING_MAP_ALT = "Bleakspire first-ring region, 6-mile hexes, north at the top";

export const CITY_LAYOUT_HEADING = "Bleakspire, compass by compass";

export const CITY_LAYOUT_LEAD =
  "Bleakspire is a walled city on a cold coast. The sea and the inlet lie along its whole eastern side. Inside the walls are seven wards: the Fortress, Hall Square, the Harbour, Manor Ward, Market Ward, Old Town and the Hollows. The Outer Ring lies outside the walls to the southwest.";

export const CITY_LAYOUT_LINES = [
  "East: the Harbour and the inlet. The Harbour ward runs down the eastern waterfront. Only a couple of quays still work; the other piers are ruined. Lockjaw's Docksmaster's office, which is also the landing office for harbour dues, stands on the quay nearest Hall Square. The Empress, the Company's ship, captained by Salt, is moored at the working quays. North of the Harbour, the inlet runs up the coast past Manor Ward.",
  "Center-east: the Fortress. The Fortress sits just inland from the Harbour. Its keep is the Company's headquarters, the tower, and the Company barracks are in the keep too. The green on the keep's north side is the Company drill and parade ground, with the keep's kitchen garden along one edge. A small recruits' barracks stands just west of the fort. On the harbour side of the Fortress stands the old Machine tower: its top is wrecked, and the keep is in use.",
  "South of the Fortress: Hall Square. Town Hall, the Mayor's seat, stands here with Tessa's statue.",
  "North and northeast: Manor Ward. The great compounds and lesser houses fill the northeast corner, including Lord Greenmantle's town lodge. The Manor gate is in the north wall here. The forest track leaves through it and runs north to the timber camps and hunters.",
  "Center: Old Town. Old Town lies north of the Fortress and west of Manor Ward, and it is mostly lived in. Corren's Cottage is here.",
  "West: the Hollows. The Hollows is the largest ward and the most abandoned. Gardens grow in the ruined shells, and the halfling enclave sits in its northern part. The Hollows gate, in the north wall on the Hollows side, is bricked up.",
  "South: Market Ward. Market Ward runs down to the southern shore. About half its shopfronts are shuttered.",
  "Southwest: the road gate and the Outer Ring. The southwest gate is the way out by land. The main guard house stands just inside it. Outside it is a gate cluster of carters' sheds, stables, a toll shelter and a few squatters. Beyond that, the old farm belt has gone wild. The main road runs southwest through it to the three walled farms, a few miles out, a morning's cart ride from the gate.",
  "South shore: the fishing beach. The fish market and smokehouses stand on the fishing beach and haul-out, south of Market Ward. Hill's Hearth, a drow-owned loyalist bar where passing nonhumans are welcome, is farther south along the shore.",
] as const;

export const CITY_SCALE = "The bar at the bottom left of the city map is 250 m.";

export const RING_LAYOUT_HEADING = "The frontier around Bleakspire";

export const RING_LAYOUT_LEAD =
  "Each big hex is 6 miles across. Under the 2024 rules, a party covers 3 hexes a day at a slow pace, 4 at a normal pace and 5 at a fast pace. Hex ids are axial (q, r).";

export const RING_LAYOUT_LINES = [
  "Center, q0r0: Bleakspire. The walled city. Charted.",
  "East, q1r0: The Inlet. Open water and fishing grounds (Food: fish). Charted. The sea continues east and northeast of the inlet.",
  "Northeast, q1r-1: Timberline. Forest worked for timber. Charted. The forest track from the Manor gate runs northeast from the city into it.",
  "Northwest, q0r-1: Northwood Hills. Wooded hills (Food: game). Traversed.",
  "West, q-1r0: Grey Heath. Open heath, empty and developable. Traversed.",
  "Southwest, q-1r1: Walled Farms Vale. Grain country (Food: grain, Greenmantle). Charted. The main road leaves the southwest gate and runs southwest through this hex to the three walled farms. The faint small grid here marks the 1-mile hexes, which are revealed only when a squad enters and searches on a commission.",
  "Southeast, q0r1: Shingle Coast. Shore hex, empty and developable. Traversed.",
  "South, q-1r2: Barrow Downs. Downs south of the Walled Farms Vale, empty and developable. Traversed.",
  "Outer ring: fog. The hexes beyond the first ring are uncharted. A few carry a rumoured note (deep forest, forest, hills, inland valleys, coast) or a question mark. A rumour is a guess, not a survey.",
] as const;

export const RING_CHART_STATUS =
  "Charted means the Company has accepted a field report. Traversed means the hex was passed through and sketched, not surveyed. Uncharted means fog.";
