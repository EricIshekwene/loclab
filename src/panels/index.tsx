import type {ComponentType} from 'react'
import type {PanelName} from '@/state/lab'
import {HairPanel} from './hair'

export const panelOf: Partial<Record<PanelName, ComponentType<{className?: string}>>> = {hair: HairPanel}
