import type { StaticImageData } from "next/image";
import type { Direction, SpecimenID } from "./studies";
import abyssMorrow from "./assets/abyss-morrow.webp";
import abyssLanternveil from "./assets/abyss-lanternveil.webp";
import abyssGlassback from "./assets/abyss-glassback.webp";
import abyssAureole from "./assets/abyss-aureole.webp";
import abyssGrin from "./assets/abyss-grin.webp";
import abyssOrison from "./assets/abyss-orison.webp";
import abyssKestrel from "./assets/abyss-kestrel.webp";
import abyssSlipstream from "./assets/abyss-slipstream.webp";
import guildMorrow from "./assets/guild-morrow.webp";
import guildLanternveil from "./assets/guild-lanternveil.webp";
import guildGlassback from "./assets/guild-glassback.webp";
import guildAureole from "./assets/guild-aureole.webp";
import guildGrin from "./assets/guild-grin.webp";
import guildOrison from "./assets/guild-orison.webp";
import guildKestrel from "./assets/guild-kestrel.webp";
import guildSlipstream from "./assets/guild-slipstream.webp";
import paradoxMorrow from "./assets/paradox-morrow.webp";
import paradoxLanternveil from "./assets/paradox-lanternveil.webp";
import paradoxGlassback from "./assets/paradox-glassback.webp";
import paradoxAureole from "./assets/paradox-aureole.webp";
import paradoxGrin from "./assets/paradox-grin.webp";
import paradoxOrison from "./assets/paradox-orison.webp";
import paradoxKestrel from "./assets/paradox-kestrel.webp";
import paradoxSlipstream from "./assets/paradox-slipstream.webp";

export const art: Record<Direction, Record<SpecimenID, StaticImageData>> = {
  abyss: {
    morrow: abyssMorrow,
    lanternveil: abyssLanternveil,
    glassback: abyssGlassback,
    aureole: abyssAureole,
    grin: abyssGrin,
    orison: abyssOrison,
    kestrel: abyssKestrel,
    slipstream: abyssSlipstream,
  },
  guild: {
    morrow: guildMorrow,
    lanternveil: guildLanternveil,
    glassback: guildGlassback,
    aureole: guildAureole,
    grin: guildGrin,
    orison: guildOrison,
    kestrel: guildKestrel,
    slipstream: guildSlipstream,
  },
  paradox: {
    morrow: paradoxMorrow,
    lanternveil: paradoxLanternveil,
    glassback: paradoxGlassback,
    aureole: paradoxAureole,
    grin: paradoxGrin,
    orison: paradoxOrison,
    kestrel: paradoxKestrel,
    slipstream: paradoxSlipstream,
  },
};
