/**
 * ECharts 图表初始化封装（uniapp renderjs方式）
 * 文档：https://github.com/ecomfe/echarts-for-weixin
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
    axisName: { color: '#666', fontSize: 12 },
    splitLine: { lineStyle: { color: '#eee' } },
    splitArea: { areaStyle: { color: ['#fff', '#f9f9f9'] } }
  },
  series: [{
    type: 'radar',
    data: [{
      value: values,
      name: '能力值',
      areaStyle: { color: 'rgba(91, 143, 249, 0.3)' },
      lineStyle: { color: '#5B8FF9' },
      itemStyle: { color: '#5B8FF9' }
    }]
  }]
})

/**
 * 初始化折线图配置
 */
export const getLineOption = (xData, yData) => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 40, right: 20, top: 20, bottom: 30 },
  xAxis: { type: 'category', data: xData, axisLabel: { fontSize: 10 } },
  yAxis: { type: 'value', min: 0, max: 100, axisLabel: { fontSize: 10 } },
  series: [{
    type: 'line',
    data: yData,
    smooth: true,
    lineStyle: { color: '#5B8FF9' },
    itemStyle: { color: '#5B8FF9' },
    areaStyle: { color: 'rgba(91, 143, 249, 0.1)' }
  }]
})

/**
 * 初始化热力图配置（日历形式）
 */
export const getHeatmapOption = (data) => ({
  tooltip: { position: 'top' },
  visualMap: {
    min: 0, max: 5,
    calculable: true,
    orient: 'horizontal',
    left: 'center',
    bottom: 0,
    inRange: { color: ['#ebedf0', '#c6e48b', '#7bc96f', '#239a3b', '#196127'] }
  },
  calendar: {
    top: 30, left: 30, right: 30,
    cellSize: ['auto', 13],
    range: new Date().getFullYear() + '',
    itemStyle: { borderWidth: 0.5 }
  },
  series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }]
})
