import type {ComponentType} from 'react'
import type {PanelName} from '@/state/lab'
import {GrowthPanel} from './growth'
import {HairPanel} from './hair'
import {HeadPanel} from './head'
import {LocPanel} from './loc'
import {ShowPanel} from './show'
import {TestsPanel} from './tests'
import {ToolsPanel} from './tools'

export const panelOf: Record<PanelName, ComponentType<{className?: string}>> = {
  hair: HairPanel, head: HeadPanel, growth: GrowthPanel, tools: ToolsPanel, tests: TestsPanel, loc: LocPanel, show: ShowPanel,
}
