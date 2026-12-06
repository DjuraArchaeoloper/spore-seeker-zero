// Species anatomy is part of the shared creature core so the web game and the Seeker app derive identical bodies.
import { anatomy } from "@spore/shared/wild/anatomy";

export { anatomy, ANATOMY_VERSION, horizontal, type Anatomy } from "@spore/shared/wild/anatomy";

export function describe(mint: string) {
  const model = anatomy(mint);
  return { ...model, model, family: model.kind };
}

export type Encounter = ReturnType<typeof describe>;


export function sequence(seed: number) {
  let value = seed | 1;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}


