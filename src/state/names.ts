// What a hair is called. Hairs from the scalp, hairs on the surface of a loc and loose hairs on it have numbers of their own.
import type {HairKind} from '@/sim/protocol'

const kinds: Record<HairKind, string> = {root: 'Hair', wound: 'Surface hair', loose: 'Loose hair'}
export const hairName = ({kind, serial}: {kind: HairKind; serial: number}) => `${kinds[kind]} ${serial + 1}`
