/**
 * 图表配置（供 echart.vue Canvas 自绘组件消费结构字段）
 * 设计语言 v22 单色极简（对标：小鸡专注）——近纯黑主色 + 中性灰网格，无彩色点缀。
 * 注意：当前 echart.vue 为纯 Canvas 2D 自绘，仅读取 indicator/series 结构；
 * 下列颜色字段为备用配置，须与 uni.scss 单色板保持一致，避免误用回退出旧暖色。
 * 唯一例外：折线数据点使用低饱和红 #B4453F（强调"单点成绩"，与评分语义色一致）。
 */

/* 与 uni.scss 对齐的单色常量（改动须同步 uni.scss） */
const C_INK = '#1A1A1A'
const C_MUTED = '#888888'
const C_HAIRLINE = '#EBEBEB'
const C_FILL = '#FAFAFA'
const C_DOT = '#B4453F'

/**
 * 初始化雷达图配置
 * @param opts.showValue true 时标签下附分值（统计页开启；报告页不传 → 行为不变）
 */
export const getRadarOption = (indicators, values, opts = {}) => ({
  tooltip: {},
  radar: {
    indicator: indicators.map(i => ({ name: i.name, max: 10 })),
    shape: 'polygon',
    splitNumber: 5,
    showValue: !!opts.showValue,
    axisName: { color: C_MUTED, fontSize: 12 },
    splitLine: { lineStyle: { color: C_HAIRLINE } },
    splitArea: { areaStyle: { color: ['#FFFFFF', C_FILL] } }
  },
  series: [{
    type: 'radar',
    data: [{
      value: values,
      name: '能力值',
      areaStyle: { color: 'rgba(26,26,26,0.08)' },
      lineStyle: { color: C_INK },
      itemStyle: { color: C_INK }
    }]
  }]
})

/**
 * 初始化折线图配置（分数趋势）
 */
export const getLineOption = (xData, yData) => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 40, right: 20, top: 20, bottom: 30 },
  xAxis: { type: 'category', data: xData, axisLabel: { fontSize: 10, color: C_MUTED } },
  yAxis: { type: 'value', min: 0, max: 100, axisLabel: { fontSize: 10, color: C_MUTED } },
  series: [{
    type: 'line',
    data: yData,
    smooth: true,
    lineStyle: { color: C_INK, width: 2 },
    itemStyle: { color: C_DOT },
    areaStyle: { color: 'rgba(26,26,26,0.06)' }
  }]
})

/**
 * 初始化热力图配置（日历形式，当前由 calendar-heatmap 组件自绘，此配置备用）
 */
export const getHeatmapOption = (data) => ({
  tooltip: { position: 'top' },
  visualMap: {
    min: 0, max: 5,
    calculable: true,
    orient: 'horizontal',
    left: 'center',
    bottom: 0,
    inRange: { color: ['#F5F5F5', '#DCDCDC', '#B4B4B4', '#6E6E6E', '#1A1A1A'] }
  },
  calendar: {
    top: 30, left: 30, right: 30,
    cellSize: ['auto', 13],
    range: new Date().getFullYear() + '',
    itemStyle: { borderWidth: 0.5 }
  },
  series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }]
})
