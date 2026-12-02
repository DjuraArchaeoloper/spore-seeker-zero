import type { CreatureFamily, CreatureLayer } from "@spore/shared";
import { SEEKER_ZERO_CREATURE_WEB_ASSETS, type WebImageAsset } from "@spore/shared/web-assets";
import astral_chrysalis_body from "../../../../packages/shared/assets/organisms/astral-chrysalis/body.png";
import astral_chrysalis_fins from "../../../../packages/shared/assets/organisms/astral-chrysalis/fins.png";
import astral_chrysalis_core from "../../../../packages/shared/assets/organisms/astral-chrysalis/core.png";
import astral_chrysalis_tendrils from "../../../../packages/shared/assets/organisms/astral-chrysalis/tendrils.png";
import astral_chrysalis_surface from "../../../../packages/shared/assets/organisms/astral-chrysalis/surface.png";
import astral_chrysalis_glow from "../../../../packages/shared/assets/organisms/astral-chrysalis/glow.png";
import celestial_queen_body from "../../../../packages/shared/assets/organisms/celestial-queen/body.png";
import celestial_queen_fins from "../../../../packages/shared/assets/organisms/celestial-queen/fins.png";
import celestial_queen_core from "../../../../packages/shared/assets/organisms/celestial-queen/core.png";
import celestial_queen_tendrils from "../../../../packages/shared/assets/organisms/celestial-queen/tendrils.png";
import celestial_queen_surface from "../../../../packages/shared/assets/organisms/celestial-queen/surface.png";
import celestial_queen_glow from "../../../../packages/shared/assets/organisms/celestial-queen/glow.png";
import crystal_bloom_body from "../../../../packages/shared/assets/organisms/crystal-bloom/body.png";
import crystal_bloom_fins from "../../../../packages/shared/assets/organisms/crystal-bloom/fins.png";
import crystal_bloom_core from "../../../../packages/shared/assets/organisms/crystal-bloom/core.png";
import crystal_bloom_tendrils from "../../../../packages/shared/assets/organisms/crystal-bloom/tendrils.png";
import crystal_bloom_surface from "../../../../packages/shared/assets/organisms/crystal-bloom/surface.png";
import crystal_bloom_glow from "../../../../packages/shared/assets/organisms/crystal-bloom/glow.png";
import nebula_spine_body from "../../../../packages/shared/assets/organisms/nebula-spine/body.png";
import nebula_spine_fins from "../../../../packages/shared/assets/organisms/nebula-spine/fins.png";
import nebula_spine_core from "../../../../packages/shared/assets/organisms/nebula-spine/core.png";
import nebula_spine_tendrils from "../../../../packages/shared/assets/organisms/nebula-spine/tendrils.png";
import nebula_spine_surface from "../../../../packages/shared/assets/organisms/nebula-spine/surface.png";
import nebula_spine_glow from "../../../../packages/shared/assets/organisms/nebula-spine/glow.png";
import nova_urchin_body from "../../../../packages/shared/assets/organisms/nova-urchin/body.png";
import nova_urchin_fins from "../../../../packages/shared/assets/organisms/nova-urchin/fins.png";
import nova_urchin_core from "../../../../packages/shared/assets/organisms/nova-urchin/core.png";
import nova_urchin_tendrils from "../../../../packages/shared/assets/organisms/nova-urchin/tendrils.png";
import nova_urchin_surface from "../../../../packages/shared/assets/organisms/nova-urchin/surface.png";
import nova_urchin_glow from "../../../../packages/shared/assets/organisms/nova-urchin/glow.png";
import pearl_medusa_body from "../../../../packages/shared/assets/organisms/pearl-medusa/body.png";
import pearl_medusa_fins from "../../../../packages/shared/assets/organisms/pearl-medusa/fins.png";
import pearl_medusa_core from "../../../../packages/shared/assets/organisms/pearl-medusa/core.png";
import pearl_medusa_tendrils from "../../../../packages/shared/assets/organisms/pearl-medusa/tendrils.png";
import pearl_medusa_surface from "../../../../packages/shared/assets/organisms/pearl-medusa/surface.png";
import pearl_medusa_glow from "../../../../packages/shared/assets/organisms/pearl-medusa/glow.png";
import prism_spine_body from "../../../../packages/shared/assets/organisms/prism-spine/body.png";
import prism_spine_fins from "../../../../packages/shared/assets/organisms/prism-spine/fins.png";
import prism_spine_core from "../../../../packages/shared/assets/organisms/prism-spine/core.png";
import prism_spine_tendrils from "../../../../packages/shared/assets/organisms/prism-spine/tendrils.png";
import prism_spine_surface from "../../../../packages/shared/assets/organisms/prism-spine/surface.png";
import prism_spine_glow from "../../../../packages/shared/assets/organisms/prism-spine/glow.png";
import ribbon_leviathan_body from "../../../../packages/shared/assets/organisms/ribbon-leviathan/body.png";
import ribbon_leviathan_fins from "../../../../packages/shared/assets/organisms/ribbon-leviathan/fins.png";
import ribbon_leviathan_core from "../../../../packages/shared/assets/organisms/ribbon-leviathan/core.png";
import ribbon_leviathan_tendrils from "../../../../packages/shared/assets/organisms/ribbon-leviathan/tendrils.png";
import ribbon_leviathan_surface from "../../../../packages/shared/assets/organisms/ribbon-leviathan/surface.png";
import ribbon_leviathan_glow from "../../../../packages/shared/assets/organisms/ribbon-leviathan/glow.png";
import void_drifter_body from "../../../../packages/shared/assets/organisms/void-drifter/body.png";
import void_drifter_fins from "../../../../packages/shared/assets/organisms/void-drifter/fins.png";
import void_drifter_core from "../../../../packages/shared/assets/organisms/void-drifter/core.png";
import void_drifter_tendrils from "../../../../packages/shared/assets/organisms/void-drifter/tendrils.png";
import void_drifter_surface from "../../../../packages/shared/assets/organisms/void-drifter/surface.png";
import void_drifter_glow from "../../../../packages/shared/assets/organisms/void-drifter/glow.png";

export const creatureLayers = {
  "astral-chrysalis": {
    body: astral_chrysalis_body,
    fins: astral_chrysalis_fins,
    core: astral_chrysalis_core,
    tendrils: astral_chrysalis_tendrils,
    surface: astral_chrysalis_surface,
    glow: astral_chrysalis_glow,
  },
  "celestial-queen": {
    body: celestial_queen_body,
    fins: celestial_queen_fins,
    core: celestial_queen_core,
    tendrils: celestial_queen_tendrils,
    surface: celestial_queen_surface,
    glow: celestial_queen_glow,
  },
  "crystal-bloom": {
    body: crystal_bloom_body,
    fins: crystal_bloom_fins,
    core: crystal_bloom_core,
    tendrils: crystal_bloom_tendrils,
    surface: crystal_bloom_surface,
    glow: crystal_bloom_glow,
  },
  "nebula-spine": {
    body: nebula_spine_body,
    fins: nebula_spine_fins,
    core: nebula_spine_core,
    tendrils: nebula_spine_tendrils,
    surface: nebula_spine_surface,
    glow: nebula_spine_glow,
  },
  "nova-urchin": {
    body: nova_urchin_body,
    fins: nova_urchin_fins,
    core: nova_urchin_core,
    tendrils: nova_urchin_tendrils,
    surface: nova_urchin_surface,
    glow: nova_urchin_glow,
  },
  "pearl-medusa": {
    body: pearl_medusa_body,
    fins: pearl_medusa_fins,
    core: pearl_medusa_core,
    tendrils: pearl_medusa_tendrils,
    surface: pearl_medusa_surface,
    glow: pearl_medusa_glow,
  },
  "prism-spine": {
    body: prism_spine_body,
    fins: prism_spine_fins,
    core: prism_spine_core,
    tendrils: prism_spine_tendrils,
    surface: prism_spine_surface,
    glow: prism_spine_glow,
  },
  "ribbon-leviathan": {
    body: ribbon_leviathan_body,
    fins: ribbon_leviathan_fins,
    core: ribbon_leviathan_core,
    tendrils: ribbon_leviathan_tendrils,
    surface: ribbon_leviathan_surface,
    glow: ribbon_leviathan_glow,
  },
  "silk-ray": SEEKER_ZERO_CREATURE_WEB_ASSETS.layers,
  "void-drifter": {
    body: void_drifter_body,
    fins: void_drifter_fins,
    core: void_drifter_core,
    tendrils: void_drifter_tendrils,
    surface: void_drifter_surface,
    glow: void_drifter_glow,
  },
} satisfies Record<CreatureFamily, Record<CreatureLayer, WebImageAsset>>;
