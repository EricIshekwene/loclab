import type {ComponentType} from 'react'
import type {PanelName} from '@/state/lab'
import {GrowthPanel} from './growth'
import {HairPanel} from './hair'
import {HeadPanel} from './head'
import {MotionPanel} from './motion'
import {TestsPanel} from './tests'

export const panelOf: Record<PanelName, ComponentType<{className?: string}>> = {hair: HairPanel, head: HeadPanel, growth: GrowthPanel, motion: MotionPanel, tests: TestsPanel}
export {DetailsCard} from './details'
