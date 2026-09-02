/**
 * 图表配置（供 echart.vue Canvas 自绘组件消费结构字段）
 * 设计语言 v7 暖意纸感杂志风：墨黑主色 + 暖灰网格 + 琥珀点缀
 * 注意：当前 echart.vue 为纯 Canvas 2D 自绘，仅读取 indicator/series 结构，
 * 下列颜色字段为备用配置，统一保持暖色系以免误用回退。
 */

/**
 * 初始化雷达图配置
 */
export const getRadarOption = (indicators, values) => ({
  tooltip: {},
  radar: {
    indicator: indicators.map(i => ({ name: i.name, max: 10 })),
    shape: 'polygon',
    splitNumber: 5,
    axisName: { color: '#888780', fontSize: 12 },
    splitLine: { lineStyle: { color: '#E8E5DD' } },
    splitArea: { areaStyle: { color: ['#F1EFE8', '#FAF7F2'] } }
  },
  series: [{
    type: 'radar',
    data: [{
      value: values,
      name: '能力值',
      areaStyle: { color: 'rgba(26,26,26,0.18)' },
      lineStyle: { color: '#1A1A1A' },
      itemStyle: { color: '#E63946' }
    }]
  }]
})

/**
 * 初始化折线图配置（分数趋势）
 */
export const getLineOption = (xData, yData) => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 40, right: 20, top: 20, bottom: 30 },
  xAxis: { type: 'category', data: xData, axisLabel: { fontSize: 10, color: '#888780' } },
  yAxis: { type: 'value', min: 0, max: 100, axisLabel: { fontSize: 10, color: '#888780' } },
  series: [{
    type: 'line',
    data: yData,
    smooth: true,
    lineStyle: { color: '#1A1A1A', width: 2 },
    itemStyle: { color: '#E63946' },
    areaStyle: { color: 'rgba(26,26,26,0.08)' }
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
    inRange: { color: ['#F1EFE8', '#D3D1C7', '#888780', '#444441', '#1A1A1A'] }
  },
  calendar: {
    top: 30, left: 30, right: 30,
    cellSize: ['auto', 13],
    range: new Date().getFullYear() + '',
    itemStyle: { borderWidth: 0.5 }
  },
  series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }]
})
