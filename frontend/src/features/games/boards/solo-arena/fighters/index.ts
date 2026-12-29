import { astronautMoveset } from './astronaut';
import { baristaMoveset } from './barista';
import { catKidMoveset } from './catKid';
import { chiikawaMoveset } from './chiikawa';
import { dekisugiMoveset } from './dekisugi';
import { doraemonMoveset } from './doraemon';
import { gengarMoveset } from './gengar';
import { gianMoveset } from './gian';
import { jigglypuffMoveset } from './jigglypuff';
import { kirbyMoveset } from './kirby';
import { marioMoveset } from './mario';
import { mushroomDruidMoveset } from './mushroomDruid';
import { nobitaMoveset } from './nobita';
import { pikachuMoveset } from './pikachu';
import { psyduckMoveset } from './psyduck';
import { sakuraMoveset } from './sakura';
import { santaMoveset } from './santa';
import { shizukaMoveset } from './shizuka';
import { snorlaxMoveset } from './snorlax';
import { squirtleMoveset } from './squirtle';
import { studentMoveset } from './student';
import { suneoMoveset } from './suneo';
import { toadMoveset } from './toad';
import type { CharacterMoveset } from './types';
import { witchMoveset } from './witch';

export type {
  CharacterMoveset,
  CombatBoneSlot,
  EasingName,
  HandPoseMode,
  HitReactTier,
  PoseBuilderContext,
  PoseKeyframe,
  PoseTarget,
  SignatureVfxFlavor,
  SlashArcCue,
  SlashArcStyle,
} from './types';

export { evalEasing, sampleKeyframeTrack, setSlash, slerpVec3 } from './keyframeEngine';

export const CHARACTER_MOVESETS: Record<string, CharacterMoveset> = {
  skin_pikachu: pikachuMoveset,
  skin_doraemon: doraemonMoveset,
  skin_mario: marioMoveset,
  skin_kirby: kirbyMoveset,
  skin_jigglypuff: jigglypuffMoveset,
  skin_squirtle: squirtleMoveset,
  skin_toad: toadMoveset,
  skin_gengar: gengarMoveset,
  skin_psyduck: psyduckMoveset,
  skin_snorlax: snorlaxMoveset,
  skin_chiikawa: chiikawaMoveset,
  skin_gian: gianMoveset,
  skin_shizuka: shizukaMoveset,
  skin_suneo: suneoMoveset,
  skin_librarian: nobitaMoveset,
  skin_dekisugi: dekisugiMoveset,
  skin_sakura: sakuraMoveset,
  skin_witch: witchMoveset,
  skin_cat: catKidMoveset,
  skin_astro: astronautMoveset,
  skin_santa: santaMoveset,
  skin_barista: baristaMoveset,
  skin_bear: mushroomDruidMoveset,
  skin_student: studentMoveset,
};

export function getCharacterMoveset(fighterCode: string): CharacterMoveset {
  return CHARACTER_MOVESETS[fighterCode] ?? studentMoveset;
}
