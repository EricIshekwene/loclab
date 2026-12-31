// The addresses that LocLab understands. Links from earlier versions open the
// same case as before.
import type {Settings, Workspace} from '@/sim/protocol'
import {setting} from '#lab/settings.js'
import type {PanelName} from './lab'

// `trials` opens a plan with twelve growth trials.
export interface Start { workspace: Workspace; change?: Settings; panel?: PanelName; page?: string; trials?: boolean }

// `marked` is the view that an offline file names inside.
export function startFrom({pathname, search, hash}: {pathname: string; search: string; hash: string}, marked = ''): Start {
  const asked = new URLSearchParams(search).get('w'), scalp = /^\/scalp\/?$/i.test(pathname) || asked === 'scalp'
  const pair = !scalp && (/two-?locs/i.test(pathname) || asked === 'pair' || (marked === 'pair' && !/^\/(head)?$/.test(pathname))), workspace: Workspace = scalp ? 'scalp' : pair ? 'pair' : 'head'
  const dated = /^#growth-(\d{1,9})$/.exec(hash), day = dated ? Number(dated[1]) : -1
  if (dated && day <= setting.ageDays.max) return {workspace, change: {ageDays: day}, panel: pair ? 'growth' : undefined}
  switch (hash) {
    case '#growth': return {workspace, panel: 'growth'}
    // The addresses below belong to earlier versions, which had no view of the scalp.
    case scalp ? hash : '': return {workspace}
    case '#pair': return {workspace, change: {patch: true}}
    case '#pair-growth': return {workspace, change: {patch: true}, panel: 'growth'}
    case '#growth90': return {workspace, change: {patch: true, ageDays: 90}, panel: 'growth'}
    case '#contact': return {workspace, change: {patch: true, ageDays: 90}, panel: 'tests', page: 'roots'}
    case '#series': return {workspace, change: {patch: true, ageDays: 90}, panel: 'tests', page: 'compare'}
    case '#week': return {workspace, change: {patch: true, ageDays: 7}, panel: 'tests', page: 'compare'}
    case '#trials': return {workspace, change: {patch: true, ageDays: 90}, panel: 'tests', page: 'plan', trials: true}
    case '#head7': return pair ? {workspace} : {workspace, change: {ageDays: 7}, panel: 'tests', page: 'roots'}
    default: return {workspace}
  }
}
