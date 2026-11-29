/**
 * The street: the pets at home live in houses side by side (Pet.pets is their order). Switching
 * between them moves the camera along the street instead of cutting: the picture of one house
 * slides out and the next one slides in. The Pi does it on the panel (pi/src/display.ts), the app
 * on the phone with the same timing.
 *
 * After the last house come the places all of them share: the yard (yard.ts, with two pets or
 * more), the playground (playground.ts, with two pets or more once a piece of it has been found)
 * and the training ground (ground.ts). The camera goes there and back the same way, as if they
 * were more houses.
 */

import { Image } from "./image";

export const PAN_SECONDS = 0.8; // to the house next door
export const PAN_PER_HOUSE = 0.25; // and this much longer for every house it passes on the way
export const YARD = "yard"; // where the camera is when it shows the yard, in place of a pet's id
export const PLAYGROUND = "playground"; // the playground
export const GROUND = "ground"; // and the training ground
export const PLACES = [YARD, PLAYGROUND, GROUND]; // the places after the last house, in their order along the street

/**
 * Where along the street `id` is: the place of its house in `ids`, or one of the places after the
 * last one (PLACES); `there`: the places the home has (with two pets or more, the yard and maybe
 * the playground; the training ground always).
 */
export function place(ids: readonly string[], id: string,
    there: readonly string[] = ids.length >= 2 ? [YARD, GROUND] : [GROUND]): number {
  if (!PLACES.includes(id)) {
    return ids.indexOf(id);
  }
  return ids.length + there.filter((other) => PLACES.indexOf(other) < PLACES.indexOf(id)).length;
}

/** How long the camera takes for `steps` houses along the street (negative: back along it). */
export function panSeconds(steps: number): number {
  return PAN_SECONDS + PAN_PER_HOUSE * Math.max(0, Math.abs(steps) - 1);
}

/** How far the pan has come at `progress` (0–1 of its time): slow at the start and the end. */
export function eased(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return p * p * (3 - 2 * p);
}

/**
 * The picture while the camera moves from `from` to `to`, `progress` (0–1) of the way; `steps`
 * says the direction: further along the street (positive), the new house comes in from the right.
 */
export function pan(from: Image, to: Image, progress: number, steps: number): Image {
  const width = from.width;
  const shift = Math.round(eased(progress) * width);
  const direction = steps < 0 ? -1 : 1;
  const img = Image.filled(width, from.height, [0, 0, 0]);
  img.blit(from, -direction * shift, 0);
  img.blit(to, direction * (width - shift), 0);
  return img;
}

/** A picture as it was before the pet came onto it, and where the pet stood (the left of its frame). */
export interface Layers {
  backdrop: Image;
  x: number;
}

/**
 * The picture while the camera follows the pet to a place along the street or back (its own scene
 * on both ends): only the backgrounds pan, `progress` (0–1) of the way. The pet, and what is drawn
 * over it, comes along on top: it walks from where it stood (`from.x`) to where it stands now in
 * `to`, so it never shows twice.
 */
export function follow(from: Layers, to: Image, toLayers: Layers, progress: number, steps: number): Image {
  const img = pan(from.backdrop, toLayers.backdrop, progress, steps);
  const width = to.width;
  const shift = Math.round((from.x - toLayers.x) * (1 - eased(progress)));
  const back = toLayers.backdrop.data;
  for (let y = 0; y < to.height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const tx = x + shift;
      if (tx < 0 || tx >= width || (to.data[i] === back[i] && to.data[i + 1] === back[i + 1] && to.data[i + 2] === back[i + 2])) {
        continue;
      }
      img.data.set(to.data.subarray(i, i + 4), (y * width + tx) * 4);
    }
  }
  return img;
}

/** What petInSight needs of the app's state of a pet (as GET /api/pet has it). */
export interface SightState {
  id: string;
  asleep?: boolean;
  trip?: unknown;
  grandma?: unknown;
  game?: { active?: boolean; spots?: unknown } | null;
  house?: { looking_in?: boolean } | null;
  yard?: { there: readonly string[] } | null;
  playground?: { there: readonly string[] } | null;
  ground?: { there: readonly string[] } | null;
}

/**
 * Whether the pet of `state` can be seen in the scene right now, so that a stroke can be on it:
 * not while it is at Grandma's or on a trip, hides in a game of hide and seek, is outside while
 * the scene shows the inside of its house, or while the scene shows a place (`shown`, one of
 * PLACES) it isn't at. With a Pi the app only knows this from the state; on the phone the scene
 * also says where exactly the pet is (PetScene.petArea).
 */
export function petInSight(state: SightState, shown: string | null): boolean {
  if (state.grandma || state.trip || (state.game?.active && state.game.spots)) {
    return false;
  }
  if (state.house?.looking_in && !state.asleep) {
    return false;
  }
  if (shown !== null && PLACES.includes(shown)) {
    const place = state[shown as "yard" | "playground" | "ground"];
    return !!place?.there.includes(state.id);
  }
  return true;
}
