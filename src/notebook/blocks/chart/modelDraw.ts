import { AXIS_DRAWS } from './modelDrawAxes'
import { CANDLE_DRAWS } from './modelDrawCandle'
import { ROUND_DRAWS } from './modelDrawRound'
import type { ChartType } from './modelKinds'
import type { DrawFn, Scene } from './modelScene'
import type { ChartData } from './modelStats'

/** How each chart type is drawn — every type has its drawing (the compiler checks it). */
const DRAWS: Record<ChartType, DrawFn> = { ...AXIS_DRAWS, ...ROUND_DRAWS, ...CANDLE_DRAWS }

/** The chart's scene: its data drawn as its type asks (stacked — where the type can be). */
export const drawChart = (type: ChartType, d: ChartData, stacked: boolean): Scene => DRAWS[type](d, { stacked })
