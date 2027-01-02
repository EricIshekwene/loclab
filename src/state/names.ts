// What a hair is called. Hairs from the scalp, hairs on the surface of a loc and loose hairs on it have numbers of their own.
import type {HairKind, Readings} from '@/sim/protocol'

const kinds: Record<HairKind, string> = {root: 'Hair', wound: 'Surface hair', loose: 'Loose hair'}
export const hairName = ({kind, serial}: {kind: HairKind; serial: number}) => `${kinds[kind]} ${serial + 1}`

// A part that was cut off keeps the name of its loc, with a number behind it.
export const wholeName = (id: string) => id.split('#')[0]
// What the hand pulls at: a loc, or a part that was cut off and has no root.
export const pulledName = ({loc, free}: Readings) => free ? `Part of ${free.loc}` : `Loc ${loc}`
