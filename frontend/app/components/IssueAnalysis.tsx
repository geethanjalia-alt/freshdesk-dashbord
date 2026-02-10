'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface IssueAnalysisProps {
  selectedView: string
}

type TabType = 'categories' | 'category_performance' | 'field_analysis'

export default function IssueAnalysis({ selectedView }: IssueAnalysisProps) {
  const [activeTab, setActiveTab] = useState<TabType>('categories')
  const [categoryMetrics, setCategoryMetrics] = useState<any[]>([])
  const [subcategoryMetrics, setSubcategoryMetrics] = useState<any[]>([])
  const [responseTimeDist, setResponseTimeDist] = useState<any[]>([])
  const [categoryCounts, setCategoryCounts] = useState<any[]>([])
  const [subcategoryCounts, setSubcategoryCounts] = useState<any[]>([])
  const [fieldAnalysis, setFieldAnalysis] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const todayDate = new Date().toISOString().split('T')[0]
  const [currentMonthIndex, setCurrentMonthIndex] = useState(0)
  const [expandedFields, setExpandedFields] = useState<Set<string>>(new Set())
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)

  // Reset month index when view changes
  useEffect(() => {
    setCurrentMonthIndex(0)
  }, [selectedView])

  // Fetch issue analysis data
  useEffect(() => {
    const dataType = getDataType(selectedView)
    setLoading(true)
    
    // Fetch issue analysis
    axios.get(`http://127.0.0.1:5000/api/data/issue_analysis?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const catMetrics = res.data?.category_metrics || []
        const subcatMetrics = res.data?.subcategory_metrics || []
        const respTimeDist = res.data?.response_time_distribution || []
        setCategoryMetrics(Array.isArray(catMetrics) ? catMetrics : [])
        setSubcategoryMetrics(Array.isArray(subcatMetrics) ? subcatMetrics : [])
        setResponseTimeDist(Array.isArray(respTimeDist) ? respTimeDist : [])
      })
      .catch(err => {
        console.error('Error fetching issue analysis:', err)
        setCategoryMetrics([])
        setSubcategoryMetrics([])
        setResponseTimeDist([])
      })

    // Fetch categories analytics (category_counts, subcategory_counts, field_analysis)
    axios.get(`http://127.0.0.1:5000/api/data/categories_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const catCounts = res.data?.category_counts || []
        const subcatCounts = res.data?.subcategory_counts || []
        const fieldData = res.data?.field_analysis || {}
        setCategoryCounts(Array.isArray(catCounts) ? catCounts : [])
        setSubcategoryCounts(Array.isArray(subcatCounts) ? subcatCounts : [])
        setFieldAnalysis(fieldData)
        // Debug log
        if (catCounts.length > 0) {
          console.log('Category counts data sample:', catCounts.slice(0, 3))
          console.log('Category counts keys:', catCounts.length > 0 ? Object.keys(catCounts[0]) : [])
        }
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching categories analytics:', err)
        setCategoryCounts([])
        setSubcategoryCounts([])
        setFieldAnalysis({})
        setLoading(false)
      })
  }, [selectedView, todayDate])

  // Get unique months from category metrics (for last_3_months view)
  const uniqueMonths = Array.from(new Set(
    categoryMetrics
      .map(item => item.Month)
      .filter(month => month && month !== 'N/A')
  )).sort()

  const showNavigation = selectedView === 'last_3_months' && uniqueMonths.length > 1

  const handleMonthChange = (index: number) => {
    if (index >= 0 && index < uniqueMonths.length) {
      setCurrentMonthIndex(index)
    }
  }

  // Get current month data to display
  const getCurrentMonthData = () => {
    if (selectedView === 'last_3_months' && uniqueMonths.length > 0) {
      const selectedMonth = uniqueMonths[currentMonthIndex]
      return {
        categoryMetrics: categoryMetrics.filter(item => item.Month === selectedMonth),
        subcategoryMetrics: subcategoryMetrics.filter(item => item.Month === selectedMonth)
      }
    }
    return {
      categoryMetrics,
      subcategoryMetrics
    }
  }

  const { categoryMetrics: currentCategoryMetrics, subcategoryMetrics: currentSubcategoryMetrics } = getCurrentMonthData()

  // Format date for display
  const formatDateForDisplay = (dateStr: string | undefined): string => {
    if (!dateStr) return 'N/A'
    if (dateStr.includes('-') && dateStr.length === 7) {
      const [year, month] = dateStr.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, 1)
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
    }
    return dateStr
  }

  if (loading) {
    return (
      <div className="row mb-4">
        <div className="col-12">
          <div className="card">
            <div className="card-body text-center p-4">
              <div className="spinner-border" role="status">
                <span className="visually-hidden">Loading...</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="row mb-4">
      <div className="col-12">
        <div className="card">
          {/* Tab Navigation */}
          <div className="card-header border-bottom">
            <ul className="nav nav-tabs card-header-tabs" role="tablist">
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'categories' ? 'active' : ''}`}
                  onClick={() => setActiveTab('categories')}
                  type="button"
                >
                  Categories
                </button>
              </li>
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'category_performance' ? 'active' : ''}`}
                  onClick={() => setActiveTab('category_performance')}
                  type="button"
                >
                  Category Performance
                </button>
              </li>
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'field_analysis' ? 'active' : ''}`}
                  onClick={() => setActiveTab('field_analysis')}
                  type="button"
                >
                  Field Analysis
                </button>
              </li>
            </ul>
          </div>

          <div className="card-body">
            {/* Categories Tab */}
            {activeTab === 'categories' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                <div className="row">
                  {/* Category Trends Chart */}
                  <div className="col-md-6 mb-4">
                    <div className="card shadow-sm" style={{ position: 'relative' }}>
                      <div className="card-header bg-light d-flex justify-content-between align-items-center">
                        <h6 className="mb-0">Category Trends</h6>
                        <button
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            const hasMonth = categoryCounts.some((item: any) => item.Month !== undefined && item.Month !== null)
                            const uniqueMonths = hasMonth ? Array.from(new Set(categoryCounts.map((item: any) => item.Month).filter(m => m && m !== 'N/A'))) : []
                            const isSingleMonth = uniqueMonths.length === 1
                            const isLive = !hasMonth || selectedView === 'live' || (selectedView === 'last_month' && isSingleMonth)
                            
                            let chartData: any
                            let chartLayout: any
                            
                            if (isLive) {
                              // Live data: Bar chart
                              const categoryTotals: any = {}
                              categoryCounts.forEach((item: any) => {
                                const category = item.issue_category || item.Category || 'Not Specified'
                                if (category !== 'Not Specified' && category !== 'N/A' && category !== '') {
                                  categoryTotals[category] = (categoryTotals[category] || 0) + (Number(item.Count) || 0)
                                }
                              })
                              const sorted = Object.entries(categoryTotals)
                                .sort((a: any, b: any) => b[1] - a[1])
                                .slice(0, 10)
                              
                              chartData = [{
                                x: sorted.map(([name]) => name),
                                y: sorted.map(([, count]) => count),
                                type: 'bar',
                                marker: {
                                  color: [
                                    '#7F3C8D', '#11A579', '#3969AC', '#F2B701', '#E73F74',
                                    '#80BA5A', '#E68310', '#008695', '#CF1C90', '#F97B1C'
                                  ].slice(0, sorted.length)
                                },
                                hovertemplate: '<b>%{x}</b><br>Count: %{y}<extra></extra>'
                              }]
                              
                              chartLayout = {
                                title: {
                                  text: 'Ticket Distribution by Category',
                                  font: { size: 18 }
                                },
                                height: 600,
                                margin: { l: 50, r: 50, t: 70, b: 100 },
                                paper_bgcolor: 'white',
                                plot_bgcolor: 'rgba(240,240,240,0.5)',
                                xaxis: { 
                                  title: 'Category',
                                  titlefont: { size: 14 },
                                  tickfont: { size: 12 },
                                  showgrid: true,
                                  type: 'category',
                                  tickangle: -45
                                },
                                yaxis: { 
                                  title: 'Number of Tickets',
                                  titlefont: { size: 14 },
                                  tickfont: { size: 12 },
                                  showgrid: true,
                                  rangemode: 'tozero'
                                },
                                hovermode: 'x unified',
                                showlegend: false
                              }
                            } else {
                              // Check if single month (last_month) - show bar chart
                              const uniqueMonths = Array.from(new Set(categoryCounts.map((item: any) => item.Month).filter(m => m && m !== 'N/A')))
                              const isSingleMonth = uniqueMonths.length === 1
                              
                              if (isSingleMonth && selectedView === 'last_month') {
                                // Single month: Bar chart
                                const categoryTotals: any = {}
                                categoryCounts.forEach((item: any) => {
                                  const category = item.issue_category || item.Category || 'Not Specified'
                                  if (category !== 'Not Specified' && category !== 'N/A' && category !== '') {
                                    categoryTotals[category] = (categoryTotals[category] || 0) + (Number(item.Count) || 0)
                                  }
                                })
                                const sorted = Object.entries(categoryTotals)
                                  .sort((a: any, b: any) => b[1] - a[1])
                                  .slice(0, 10)
                                
                                chartData = [{
                                  x: sorted.map(([name]) => name),
                                  y: sorted.map(([, count]) => count),
                                  type: 'bar',
                                  marker: {
                                    color: [
                                      '#7F3C8D', '#11A579', '#3969AC', '#F2B701', '#E73F74',
                                      '#80BA5A', '#E68310', '#008695', '#CF1C90', '#F97B1C'
                                    ].slice(0, sorted.length)
                                  },
                                  hovertemplate: '<b>%{x}</b><br>Count: %{y}<extra></extra>'
                                }]
                                
                                chartLayout = {
                                  title: {
                                    text: 'Ticket Distribution by Category',
                                    font: { size: 18 }
                                  },
                                  height: 600,
                                  margin: { l: 50, r: 50, t: 70, b: 100 },
                                  paper_bgcolor: 'white',
                                  plot_bgcolor: 'rgba(240,240,240,0.5)',
                                  xaxis: { 
                                    title: 'Category',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true,
                                    type: 'category',
                                    tickangle: -45
                                  },
                                  yaxis: { 
                                    title: 'Number of Tickets',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true,
                                    rangemode: 'tozero'
                                  },
                                  hovermode: 'x unified',
                                  showlegend: false
                                }
                              } else {
                                // Multiple months: Stacked area chart
                                const transformedData: any[] = []
                                categoryCounts.forEach((item: any) => {
                                  const category = item.issue_category || item.Category || 'Not Specified'
                                  if (category !== 'Not Specified' && category !== 'N/A' && category !== '') {
                                    transformedData.push({
                                      Month: item.Month || 'N/A',
                                      Count: Number(item.Count) || 0,
                                      Category: category
                                    })
                                  }
                                })
                                const categoryTotals: any = {}
                                transformedData.forEach((item: any) => {
                                  categoryTotals[item.Category] = (categoryTotals[item.Category] || 0) + item.Count
                                })
                                const topCategories = Object.entries(categoryTotals)
                                  .sort((a: any, b: any) => b[1] - a[1])
                                  .slice(0, 8)
                                  .map(([cat]) => cat)
                                const filteredData = transformedData.filter(item => 
                                  topCategories.includes(item.Category)
                                )
                                const months = Array.from(new Set(filteredData.map(item => item.Month))).sort()
                                const colors = [
                                  '#7F3C8D', '#11A579', '#3969AC', '#F2B701', '#E73F74',
                                  '#80BA5A', '#E68310', '#008695', '#CF1C90', '#F97B1C'
                                ]
                                chartData = topCategories.map((category, idx) => {
                                  const counts = months.map(month => {
                                    const item = filteredData.find(d => 
                                      d.Category === category && d.Month === month
                                    )
                                    return Number(item?.Count) || 0
                                  })
                                  return {
                                    x: months,
                                    y: counts,
                                    type: 'scatter',
                                    mode: 'lines',
                                    name: category,
                                    fill: idx === 0 ? 'tozeroy' : 'tonexty',
                                    stackgroup: 'one',
                                    line: { width: 0 },
                                    fillcolor: colors[idx % colors.length],
                                    hovertemplate: `<b>${category}</b><br>Month: %{x}<br>Count: %{y}<extra></extra>`
                                  }
                                })
                                
                                chartLayout = {
                                  title: {
                                    text: 'Monthly Ticket Distribution by Category',
                                    font: { size: 18 }
                                  },
                                  height: 600,
                                  margin: { l: 50, r: 50, t: 70, b: 50 },
                                  paper_bgcolor: 'white',
                                  plot_bgcolor: 'rgba(240,240,240,0.5)',
                                  xaxis: { 
                                    title: 'Month',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true,
                                    type: 'category'
                                  },
                                  yaxis: { 
                                    title: 'Number of Tickets',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true
                                  },
                                  hovermode: 'x unified',
                                  legend: { 
                                    orientation: 'h', 
                                    yanchor: 'bottom', 
                                    y: -0.3, 
                                    xanchor: 'center',
                                    x: 0.5,
                                    font: { size: 11 }
                                  }
                                }
                              }
                            }
                            
                            setFullscreenChart({ type: 'category', data: chartData, layout: chartLayout })
                          }}
                          title="Full Screen"
                        >
                          <i className="bi bi-arrows-fullscreen"></i>
                        </button>
                      </div>
                      <div className="card-body">
                        {categoryCounts.length > 0 ? (
                          <Plot
                            data={(() => {
                              // Check if this is live data or last_month (no Month column or single month)
                              const hasMonth = categoryCounts.some((item: any) => item.Month !== undefined && item.Month !== null)
                              const uniqueMonths = hasMonth ? Array.from(new Set(categoryCounts.map((item: any) => item.Month).filter(m => m && m !== 'N/A'))) : []
                              const isSingleMonth = uniqueMonths.length === 1
                              
                              if (!hasMonth || selectedView === 'live' || (selectedView === 'last_month' && isSingleMonth)) {
                                // Live data or last_month (single month): Show bar chart instead of time series
                                const categoryTotals: any = {}
                                categoryCounts.forEach((item: any) => {
                                  const category = item.issue_category || item.Category || 'Not Specified'
                                  if (category !== 'Not Specified' && category !== 'N/A' && category !== '') {
                                    categoryTotals[category] = (categoryTotals[category] || 0) + (Number(item.Count) || 0)
                                  }
                                })
                                
                                const sorted = Object.entries(categoryTotals)
                                  .sort((a: any, b: any) => b[1] - a[1])
                                  .slice(0, 10)
                                
                                return [{
                                  x: sorted.map(([name]) => name),
                                  y: sorted.map(([, count]) => count),
                                  type: 'bar',
                                  marker: {
                                    color: [
                                      '#7F3C8D', '#11A579', '#3969AC', '#F2B701', '#E73F74',
                                      '#80BA5A', '#E68310', '#008695', '#CF1C90', '#F97B1C'
                                    ].slice(0, sorted.length)
                                  },
                                  hovertemplate: '<b>%{x}</b><br>Count: %{y}<extra></extra>'
                                }]
                              }
                              
                              // Month-wise data: Show stacked area chart
                              // Transform data to match px.area format: [{Month, Count, Category}, ...]
                              // Exclude "Not Specified" values
                              const transformedData: any[] = []
                              categoryCounts.forEach((item: any) => {
                                const category = item.issue_category || item.Category || 'Not Specified'
                                if (category !== 'Not Specified' && category !== 'N/A' && category !== '') {
                                  transformedData.push({
                                    Month: item.Month || 'N/A',
                                    Count: Number(item.Count) || 0,
                                    Category: category
                                  })
                                }
                              })
                              
                              if (transformedData.length === 0) {
                                return []
                              }
                              
                              // Get top 8 categories by total count
                              const categoryTotals: any = {}
                              transformedData.forEach((item: any) => {
                                categoryTotals[item.Category] = (categoryTotals[item.Category] || 0) + item.Count
                              })
                              const topCategories = Object.entries(categoryTotals)
                                .sort((a: any, b: any) => b[1] - a[1])
                                .slice(0, 8)
                                .map(([cat]) => cat)
                              
                              // Filter to top categories only
                              const filteredData = transformedData.filter(item => 
                                topCategories.includes(item.Category)
                              )
                              
                              // Get unique months sorted
                              const months = Array.from(new Set(filteredData.map(item => item.Month)))
                                .filter(m => m && m !== 'N/A')
                                .sort()
                              
                              if (months.length === 0) {
                                return []
                              }
                              
                              // Create traces for each category (matching px.area stacked area chart)
                              // Plotly qualitative Bold colors
                              const colors = [
                                '#7F3C8D', '#11A579', '#3969AC', '#F2B701', '#E73F74',
                                '#80BA5A', '#E68310', '#008695', '#CF1C90', '#F97B1C'
                              ]
                              
                              const traces = topCategories.map((category, idx) => {
                                const counts = months.map(month => {
                                  const item = filteredData.find(d => 
                                    d.Category === category && d.Month === month
                                  )
                                  return Number(item?.Count) || 0
                                })
                                
                                // Check if this category has any data
                                const hasData = counts.some(c => c > 0)
                                if (!hasData) {
                                  return null
                                }
                                
                                return {
                                  x: months,
                                  y: counts,
                                  type: 'scatter',
                                  mode: 'lines',
                                  name: category,
                                  fill: idx === 0 ? 'tozeroy' : 'tonexty',
                                  stackgroup: 'one',
                                  line: { width: 0 },
                                  fillcolor: colors[idx % colors.length],
                                  hovertemplate: `<b>${category}</b><br>Month: %{x}<br>Count: %{y}<extra></extra>`,
                                  showlegend: true
                                }
                              }).filter((trace): trace is any => trace !== null)
                              
                              // Debug: log if no traces
                              if (traces.length === 0) {
                                console.warn('No valid traces generated for category chart', {
                                  categoryCounts: categoryCounts.length,
                                  transformedData: transformedData.length,
                                  topCategories,
                                  months
                                })
                              }
                              
                              return traces
                            })()}
                            layout={(() => {
                              const hasMonth = categoryCounts.some((item: any) => item.Month !== undefined && item.Month !== null)
                              const isLive = !hasMonth || selectedView === 'live'
                              
                              if (isLive) {
                                return {
                                  title: {
                                    text: 'Ticket Distribution by Category',
                                    font: { size: 18 }
                                  },
                                  height: 500,
                                  margin: { l: 50, r: 50, t: 70, b: 100 },
                                  paper_bgcolor: 'white',
                                  plot_bgcolor: 'rgba(240,240,240,0.5)',
                                  xaxis: { 
                                    title: 'Category',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true,
                                    type: 'category',
                                    tickangle: -45
                                  },
                                  yaxis: { 
                                    title: 'Number of Tickets',
                                    titlefont: { size: 14 },
                                    tickfont: { size: 12 },
                                    showgrid: true,
                                    rangemode: 'tozero'
                                  },
                                  hovermode: 'x unified',
                                  showlegend: false
                                }
                              }
                              
                              return {
                                title: {
                                  text: 'Monthly Ticket Distribution by Category',
                                  font: { size: 18 }
                                },
                                height: 500,
                                margin: { l: 50, r: 50, t: 70, b: 50 },
                                paper_bgcolor: 'white',
                                plot_bgcolor: 'rgba(240,240,240,0.5)',
                                xaxis: { 
                                  title: 'Month',
                                  titlefont: { size: 14 },
                                  tickfont: { size: 12 },
                                  showgrid: true,
                                  type: 'category',
                                  categoryorder: 'category ascending'
                                },
                                yaxis: { 
                                  title: 'Number of Tickets',
                                  titlefont: { size: 14 },
                                  tickfont: { size: 12 },
                                  showgrid: true,
                                  rangemode: 'tozero'
                                },
                                hovermode: 'x unified',
                                legend: { 
                                  orientation: 'h', 
                                  yanchor: 'bottom', 
                                  y: -0.3, 
                                  xanchor: 'center',
                                  x: 0.5,
                                  font: { size: 11 }
                                }
                              }
                            })()}
                            config={{ 
                              displayModeBar: true,
                              modeBarButtonsToInclude: ['zoom2d', 'pan2d', 'select2d', 'lasso2d', 'zoomIn2d', 'zoomOut2d', 'autoScale2d', 'resetScale2d', 'toImage', 'fullscreen'],
                              displaylogo: false
                            }}
                            style={{ width: '100%', height: '100%' }}
                          />
                        ) : (
                          <p className="text-muted text-center">No category trends data available</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Subcategory Distribution Chart */}
                  <div className="col-md-6 mb-4">
                    <div className="card shadow-sm" style={{ position: 'relative' }}>
                      <div className="card-header bg-light d-flex justify-content-between align-items-center">
                        <h6 className="mb-0">Subcategory Distribution</h6>
                        <button
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            const subcatTotals: any = {}
                            subcategoryCounts.forEach((item: any) => {
                              const subcat = item.issue_sub_category || 'Not Specified'
                              if (subcat !== 'Not Specified' && subcat !== 'N/A' && subcat !== '') {
                                subcatTotals[subcat] = (subcatTotals[subcat] || 0) + (item.Count || 0)
                              }
                            })
                            const sorted = Object.entries(subcatTotals)
                              .sort((a: any, b: any) => a[1] - b[1])
                              .slice(0, 15)
                            const chartData = [{
                              x: sorted.map(([, count]) => count),
                              y: sorted.map(([name]) => name),
                              type: 'bar',
                              orientation: 'h',
                              marker: { 
                                color: sorted.map(([, count]) => count),
                                colorscale: 'Viridis',
                                showscale: true,
                                colorbar: {
                                  title: 'Count',
                                  titlefont: { size: 12 }
                                },
                                line: { width: 0 }
                              },
                              hovertemplate: '<b>%{y}</b><br>Count: %{x}<extra></extra>',
                              textposition: 'auto'
                            }]
                            const chartLayout = {
                              title: {
                                text: 'Top Subcategories by Ticket Volume',
                                font: { size: 16 }
                              },
                              height: 600,
                              margin: { l: 50, r: 20, t: 70, b: 50 },
                              xaxis: { 
                                title: 'Number of Tickets',
                                titlefont: { size: 14 }
                              },
                              yaxis: { 
                                title: 'Subcategory',
                                autorange: 'reversed',
                                titlefont: { size: 14 }
                              },
                              showlegend: false,
                              paper_bgcolor: 'white',
                              plot_bgcolor: 'rgba(240,240,240,0.5)'
                            }
                            setFullscreenChart({ type: 'subcategory', data: chartData, layout: chartLayout })
                          }}
                          title="Full Screen"
                        >
                          <i className="bi bi-arrows-fullscreen"></i>
                        </button>
                      </div>
                      <div className="card-body">
                        {subcategoryCounts.length > 0 ? (
                          <Plot
                            data={[{
                              x: (() => {
                                // Aggregate subcategories (matching px.bar format)
                                // Exclude "Not Specified" values
                                const subcatTotals: any = {}
                                subcategoryCounts.forEach((item: any) => {
                                  const subcat = item.issue_sub_category || 'Not Specified'
                                  if (subcat !== 'Not Specified' && subcat !== 'N/A' && subcat !== '') {
                                    subcatTotals[subcat] = (subcatTotals[subcat] || 0) + (Number(item.Count) || 0)
                                  }
                                })
                                // Sort by count ascending (for reversed y-axis - largest at top)
                                const sorted = Object.entries(subcatTotals)
                                  .sort((a: any, b: any) => a[1] - b[1])
                                  .slice(0, 15)
                                return sorted.map(([, count]) => count)
                              })(),
                              y: (() => {
                                const subcatTotals: any = {}
                                subcategoryCounts.forEach((item: any) => {
                                  const subcat = item.issue_sub_category || 'Not Specified'
                                  if (subcat !== 'Not Specified' && subcat !== 'N/A' && subcat !== '') {
                                    subcatTotals[subcat] = (subcatTotals[subcat] || 0) + (Number(item.Count) || 0)
                                  }
                                })
                                const sorted = Object.entries(subcatTotals)
                                  .sort((a: any, b: any) => a[1] - b[1])
                                  .slice(0, 15)
                                return sorted.map(([name]) => name)
                              })(),
                              type: 'bar',
                              orientation: 'h',
                              marker: { 
                                color: (() => {
                                  const subcatTotals: any = {}
                                  subcategoryCounts.forEach((item: any) => {
                                    const subcat = item.issue_sub_category || 'Not Specified'
                                    if (subcat !== 'Not Specified' && subcat !== 'N/A' && subcat !== '') {
                                      subcatTotals[subcat] = (subcatTotals[subcat] || 0) + (Number(item.Count) || 0)
                                    }
                                  })
                                  const sorted = Object.entries(subcatTotals)
                                    .sort((a: any, b: any) => a[1] - b[1])
                                    .slice(0, 15)
                                  return sorted.map(([, count]) => count)
                                })(),
                                colorscale: 'Viridis',
                                showscale: true,
                                colorbar: {
                                  title: 'Count',
                                  titlefont: { size: 12 }
                                },
                                line: { width: 0 }
                              },
                              hovertemplate: '<b>%{y}</b><br>Count: %{x}<extra></extra>',
                              textposition: 'auto'
                            }]}
                            layout={{
                              title: {
                                text: 'Top Subcategories by Ticket Volume',
                                font: { size: 16 }
                              },
                              height: 500,
                              margin: { l: 50, r: 20, t: 70, b: 50 },
                              xaxis: { 
                                title: 'Number of Tickets',
                                titlefont: { size: 14 }
                              },
                              yaxis: { 
                                title: 'Subcategory',
                                autorange: 'reversed', // Largest values at top
                                titlefont: { size: 14 }
                              },
                              showlegend: false,
                              paper_bgcolor: 'white',
                              plot_bgcolor: 'rgba(240,240,240,0.5)'
                            }}
                            config={{ 
                              displayModeBar: true,
                              modeBarButtonsToInclude: ['zoom2d', 'pan2d', 'select2d', 'lasso2d', 'zoomIn2d', 'zoomOut2d', 'autoScale2d', 'resetScale2d', 'toImage', 'fullscreen'],
                              displaylogo: false
                            }}
                            style={{ width: '100%', height: '100%' }}
                          />
                        ) : (
                          <p className="text-muted text-center">No subcategory distribution data available</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Category Performance Tab */}
            {activeTab === 'category_performance' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {/* Month Navigation */}
                {showNavigation && (
                  <div className="mb-3">
                    <div className="d-flex gap-2 flex-wrap justify-content-center">
                      {uniqueMonths.map((month, index) => (
                        <button
                          key={index}
                          className={`btn btn-sm month-nav-btn ${
                            currentMonthIndex === index 
                              ? 'active' 
                              : ''
                          }`}
                          onClick={() => handleMonthChange(index)}
                        >
                          {formatDateForDisplay(month)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Category Metrics Table */}
                {currentCategoryMetrics.length > 0 && (
                  <div className="mb-4">
                    <h6 className="mb-3">Category Performance</h6>
                    <div className="table-responsive">
                      <table className="table table-striped table-hover">
                        <thead>
                          <tr>
                            <th>Category</th>
                            {selectedView !== 'live' && <th>Month</th>}
                            <th className="text-end">Tickets Count</th>
                            <th className="text-end">Avg First Response Time (hrs)</th>
                            <th className="text-end">SLA Violation %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentCategoryMetrics.map((item: any, index: number) => (
                            <tr key={index}>
                              <td>{item.Category || 'Unknown'}</td>
                              {selectedView !== 'live' && (
                                <td>{formatDateForDisplay(item.Month)}</td>
                              )}
                              <td className="text-end">{item.Tickets_Count?.toLocaleString() || 0}</td>
                              <td className="text-end">{item.Avg_First_Response_Time?.toFixed(2) || 'N/A'}</td>
                              <td className="text-end">{item.SLA_Violation_Percentage?.toFixed(2) || '0.00'}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Subcategory Metrics Table */}
                {currentSubcategoryMetrics.length > 0 && (
                  <div>
                    <h6 className="mb-3">Subcategory Performance</h6>
                    <div className="table-responsive">
                      <table className="table table-striped table-hover">
                        <thead>
                          <tr>
                            <th>Category</th>
                            <th>Sub Category</th>
                            {selectedView !== 'live' && <th>Month</th>}
                            <th className="text-end">Tickets Count</th>
                            <th className="text-end">Avg First Response Time (hrs)</th>
                            <th className="text-end">SLA Violation %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentSubcategoryMetrics.map((item: any, index: number) => (
                            <tr key={index}>
                              <td>{item.Category || 'Unknown'}</td>
                              <td>{item['Sub Category'] || 'Unknown'}</td>
                              {selectedView !== 'live' && (
                                <td>{formatDateForDisplay(item.Month)}</td>
                              )}
                              <td className="text-end">{item.Tickets_Count?.toLocaleString() || 0}</td>
                              <td className="text-end">{item.Avg_First_Response_Time?.toFixed(2) || 'N/A'}</td>
                              <td className="text-end">{item.SLA_Violation_Percentage?.toFixed(2) || '0.00'}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {currentCategoryMetrics.length === 0 && currentSubcategoryMetrics.length === 0 && (
                  <p className="text-muted text-center">No category performance data available</p>
                )}
              </div>
            )}

            {/* Field Analysis Tab */}
            {activeTab === 'field_analysis' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {Object.keys(fieldAnalysis).length > 0 ? (
                  <div className="accordion" id="fieldAccordion">
                    {Object.entries(fieldAnalysis).map(([fieldName, fieldData]: [string, any], index: number) => {
                      if (!Array.isArray(fieldData) || fieldData.length === 0) return null

                      // Get the actual field column name
                      // Backend uses lowercase column names (client, issue_owner, etc.) but labels are capitalized
                      const firstItem = fieldData[0]
                      const actualFieldColumn = Object.keys(firstItem).find(key => 
                        key !== 'Month' && key !== 'Count'
                      ) || fieldName.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_')
                      
                      // Debug log for Client field
                      if (fieldName === 'Client') {
                        console.log('Client field analysis:', {
                          fieldName,
                          actualFieldColumn,
                          sampleItem: firstItem,
                          dataLength: fieldData.length
                        })
                      }

                      const fieldId = `field-${index}`
                      const isExpanded = expandedFields.has(fieldId)

                      // Get top values for chart (top 8) - EXCLUDE "Not Specified" from chart
                      const fieldCounts = fieldData.reduce((acc: any, item: any) => {
                        const key = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                        acc[key] = (acc[key] || 0) + (item.Count || 0)
                        return acc
                      }, {})

                      // Filter out "Not Specified" for chart, but keep all data for table
                      const chartFieldCounts = Object.fromEntries(
                        Object.entries(fieldCounts).filter(([key]) => 
                          key !== 'Not Specified' && key !== 'N/A' && key !== ''
                        )
                      )

                      const topValues = Object.entries(chartFieldCounts)
                        .sort((a: any, b: any) => b[1] - a[1])
                        .slice(0, 8)
                        .map(([name]) => name)

                      // filteredData for table - includes all values including "Not Specified"
                      const filteredData = fieldData.filter((item: any) => {
                        const value = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                        // Include top chart values OR "Not Specified" for table
                        return topValues.includes(value) || value === 'Not Specified'
                      })
                      
                      // chartFilteredData - excludes "Not Specified" for chart only
                      const chartFilteredData = fieldData.filter((item: any) => {
                        const value = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                        return topValues.includes(value)
                      })

                      // Check if this is live data (no Month column)
                      const hasMonth = fieldData.some((item: any) => item.Month !== undefined && item.Month !== null)
                      const isLive = !hasMonth || selectedView === 'live'
                      
                      // Prepare chart data based on field type (matching analyze_tickets.py logic)
                      const months = hasMonth 
                        ? Array.from(new Set(fieldData.map((item: any) => item.Month).filter(m => m))).sort()
                        : []
                      
                      let chartData: any[] = []
                      let chartLayout: any = {
                        xaxis: {},
                        yaxis: {}
                      }
                      
                      if (fieldName === 'Category' || fieldName === 'Sub Category') {
                        // Grouped bar chart for category fields
                        chartData = topValues.map((value) => {
                          const counts = months.map(month => {
                            const item = chartFilteredData.find((d: any) => 
                              (d[actualFieldColumn] || d[fieldName] || 'Not Specified') === value && d.Month === month
                            )
                            return item?.Count || 0
                          })
                          return {
                            x: months,
                            y: counts,
                            type: 'bar',
                            name: value
                          }
                        })
                        chartLayout = {
                          ...chartLayout,
                          barmode: 'group',
                          title: `Monthly Ticket Distribution by ${fieldName}`
                        }
                      } else if (fieldName === 'Issue Owner' || fieldName === 'Sub - Issue Owner') {
                        // Stacked bar chart for ownership fields (month-wise) OR horizontal bar chart for live data
                        if (isLive) {
                          // Live data: Show horizontal bar chart
                          const ownerTotals: any = {}
                          chartFilteredData.forEach((item: any) => {
                            const value = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                            if (value !== 'Not Specified' && value !== 'N/A' && value !== '') {
                              ownerTotals[value] = (ownerTotals[value] || 0) + (Number(item.Count) || 0)
                            }
                          })
                          const sortedOwners = Object.entries(ownerTotals)
                            .sort((a: any, b: any) => b[1] - a[1])
                            .slice(0, 15)
                          
                          chartData = [{
                            x: sortedOwners.map(([, count]) => count),
                            y: sortedOwners.map(([name]) => name),
                            type: 'bar',
                            orientation: 'h',
                            marker: {
                              color: sortedOwners.map(([, count]) => count),
                              colorscale: 'Viridis',
                              showscale: true,
                              colorbar: { title: 'Count' }
                            },
                            hovertemplate: '<b>%{y}</b><br>Count: %{x}<extra></extra>'
                          }]
                          
                          chartLayout = {
                            ...chartLayout,
                            title: `Tickets by ${fieldName}`,
                            yaxis: { ...chartLayout.yaxis, autorange: 'reversed' }
                          }
                        } else {
                          // Month-wise data: Stacked bar chart
                          chartData = topValues.map((value) => {
                            const counts = months.map(month => {
                              const item = chartFilteredData.find((d: any) => 
                                (d[actualFieldColumn] || d[fieldName] || 'Not Specified') === value && d.Month === month
                              )
                              return item?.Count || 0
                            })
                            return {
                              x: months,
                              y: counts,
                              type: 'bar',
                              name: value
                            }
                          })
                          chartLayout = {
                            ...chartLayout,
                            barmode: 'stack',
                            title: `Monthly Tickets by ${fieldName}`
                          }
                        }
                      } else if (fieldName === 'Pending On') {
                        // Horizontal bar chart for pending status
                        const pendingTotals: any = {}
                        chartFilteredData.forEach((item: any) => {
                          const value = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                          if (value !== 'Not Specified' && value !== 'N/A' && value !== '') {
                            pendingTotals[value] = (pendingTotals[value] || 0) + (item.Count || 0)
                          }
                        })
                        const sortedPending = Object.entries(pendingTotals)
                          .sort((a: any, b: any) => a[1] - b[1])
                          .slice(0, 15)
                        
                        chartData = [{
                          x: sortedPending.map(([, count]) => count),
                          y: sortedPending.map(([name]) => name),
                          type: 'bar',
                          orientation: 'h',
                          marker: {
                            color: sortedPending.map(([, count]) => count),
                            colorscale: 'Viridis',
                            showscale: true,
                            colorbar: { title: 'Count' }
                          }
                        }]
                        chartLayout = {
                          ...chartLayout,
                          title: 'Tickets by Pending Status',
                          yaxis: { ...chartLayout.yaxis, autorange: 'reversed' }
                        }
                      } else {
                        // Default: Line chart with markers (for Client, Pod, etc.) OR bar chart for live data
                        if (isLive) {
                          // Live data: Show horizontal bar chart
                          const liveTotals: any = {}
                          chartFilteredData.forEach((item: any) => {
                            const value = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                            if (value !== 'Not Specified' && value !== 'N/A' && value !== '') {
                              liveTotals[value] = (liveTotals[value] || 0) + (Number(item.Count) || 0)
                            }
                          })
                          const sortedLive = Object.entries(liveTotals)
                            .sort((a: any, b: any) => b[1] - a[1])
                            .slice(0, 15)
                          
                          chartData = [{
                            x: sortedLive.map(([, count]) => count),
                            y: sortedLive.map(([name]) => name),
                            type: 'bar',
                            orientation: 'h',
                            marker: {
                              color: sortedLive.map(([, count]) => count),
                              colorscale: 'Viridis',
                              showscale: true,
                              colorbar: { title: 'Count' }
                            },
                            hovertemplate: '<b>%{y}</b><br>Count: %{x}<extra></extra>'
                          }]
                          
                          chartLayout = {
                            ...chartLayout,
                            title: `Ticket Distribution by ${fieldName}`,
                            yaxis: { ...chartLayout.yaxis, autorange: 'reversed' }
                          }
                        } else {
                          // Month-wise data: Line chart with markers
                          chartData = topValues.map((value) => {
                            const counts = months.map(month => {
                              const item = chartFilteredData.find((d: any) => {
                                const fieldValue = d[actualFieldColumn] || d[fieldName] || 'Not Specified'
                                return fieldValue === value && d.Month === month
                              })
                              return Number(item?.Count) || 0
                            })
                            
                            // Check if this trace has any data
                            const hasData = counts.some(c => c > 0)
                            if (!hasData) {
                              return null
                            }
                            
                            return {
                              x: months,
                              y: counts,
                              type: 'scatter',
                              mode: 'lines+markers',
                              name: value,
                              marker: { size: 8 },
                              line: { width: 2 }
                            }
                          }).filter((trace): trace is any => trace !== null)
                          
                          chartLayout = {
                            ...chartLayout,
                            title: `Monthly Ticket Trend by ${fieldName}`
                          }
                        }
                        
                        // Debug log for Client
                        if (fieldName === 'Client') {
                          console.log('Client chart data:', {
                            isLive,
                            hasMonth,
                            topValues,
                            chartData: chartData.length,
                            months,
                            sampleTrace: chartData[0]
                          })
                        }
                      }

                      return (
                        <div key={fieldName} className="accordion-item mb-2">
                          <h2 className="accordion-header" id={`heading-${fieldId}`}>
                            <button
                              className={`accordion-button ${isExpanded ? '' : 'collapsed'}`}
                              type="button"
                              onClick={() => {
                                const newExpanded = new Set(expandedFields)
                                if (isExpanded) {
                                  newExpanded.delete(fieldId)
                                } else {
                                  newExpanded.add(fieldId)
                                }
                                setExpandedFields(newExpanded)
                              }}
                              style={{ backgroundColor: '#2d3748', color: 'white', cursor: 'pointer' }}
                            >
                              {fieldName} Analysis
                            </button>
                          </h2>
                          {isExpanded && (
                            <div className="accordion-collapse collapse show">
                              <div className="accordion-body">
                                {/* Visualization Chart */}
                                <div className="card shadow-sm mb-4">
                                  <div className="card-header bg-light d-flex justify-content-between align-items-center">
                                    <h6 className="mb-0">{fieldName} Visualization</h6>
                                    <button
                                      className="btn btn-sm btn-outline-secondary"
                                      onClick={() => {
                                        setFullscreenChart({ 
                                          type: fieldName, 
                                          data: chartData, 
                                          layout: {
                                            ...chartLayout,
                                            height: 600,
                                            margin: { l: 50, r: 50, t: 70, b: 50 },
                                            titlefont: { size: 18 },
                                            paper_bgcolor: 'white',
                                            plot_bgcolor: 'rgba(240,240,240,0.5)',
                                            xaxis: { 
                                              ...chartLayout.xaxis,
                                              title: chartLayout.xaxis?.title || 'Month',
                                              titlefont: { size: 14 },
                                              tickfont: { size: 12 },
                                              showgrid: chartLayout.xaxis?.showgrid !== false
                                            },
                                            yaxis: { 
                                              ...chartLayout.yaxis,
                                              title: chartLayout.yaxis?.title || 'Number of Tickets',
                                              titlefont: { size: 14 },
                                              tickfont: { size: 12 },
                                              showgrid: chartLayout.yaxis?.showgrid !== false
                                            },
                                            hovermode: 'x unified',
                                            legend: { 
                                              orientation: 'h', 
                                              yanchor: 'bottom', 
                                              y: -0.3, 
                                              xanchor: 'center',
                                              x: 0.5
                                            }
                                          }
                                        })
                                      }}
                                      title="Full Screen"
                                    >
                                      <i className="bi bi-arrows-fullscreen"></i>
                                    </button>
                                  </div>
                                  <div className="card-body">
                                    {chartData && chartData.length > 0 ? (
                                      <Plot
                                        data={chartData}
                                        layout={{
                                          ...chartLayout,
                                          height: 500,
                                          margin: { l: 50, r: 50, t: 70, b: 50 },
                                          titlefont: { size: 18 },
                                          paper_bgcolor: 'white',
                                          plot_bgcolor: 'rgba(240,240,240,0.5)',
                                          xaxis: { 
                                            ...chartLayout.xaxis,
                                            title: chartLayout.xaxis?.title || 'Month',
                                            titlefont: { size: 14 },
                                            tickfont: { size: 12 },
                                            showgrid: chartLayout.xaxis?.showgrid !== false,
                                            type: 'category'
                                          },
                                          yaxis: { 
                                            ...chartLayout.yaxis,
                                            title: chartLayout.yaxis?.title || 'Number of Tickets',
                                            titlefont: { size: 14 },
                                            tickfont: { size: 12 },
                                            showgrid: chartLayout.yaxis?.showgrid !== false,
                                            rangemode: 'tozero'
                                          },
                                          hovermode: 'x unified',
                                          legend: { 
                                            orientation: 'h', 
                                            yanchor: 'bottom', 
                                            y: -0.3, 
                                            xanchor: 'center',
                                            x: 0.5
                                          }
                                        }}
                                        config={{ 
                                          displayModeBar: true,
                                          modeBarButtonsToInclude: ['zoom2d', 'pan2d', 'select2d', 'lasso2d', 'zoomIn2d', 'zoomOut2d', 'autoScale2d', 'resetScale2d', 'toImage', 'fullscreen'],
                                          displaylogo: false
                                        }}
                                        style={{ width: '100%', height: '100%' }}
                                      />
                                    ) : (
                                      <p className="text-muted text-center p-4">
                                        No chart data available. Check console for details.
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {/* Detailed Data Table */}
                                <div className="card shadow-sm">
                                  <div className="card-header bg-light">
                                    <h6 className="mb-0">Detailed Data</h6>
                                  </div>
                                  <div className="card-body p-0">
                                    <div className="table-responsive">
                                      <table className="table table-striped table-hover table-sm mb-0">
                                        <thead className="table-light">
                                          <tr>
                                            <th>{fieldName}</th>
                                            {selectedView !== 'live' && <th>Month</th>}
                                            <th className="text-end">Count</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {filteredData.map((item: any, idx: number) => {
                                            const fieldValue = item[actualFieldColumn] || item[fieldName] || 'Not Specified'
                                            return (
                                              <tr key={idx}>
                                                <td>{fieldValue}</td>
                                                {selectedView !== 'live' && (
                                                  <td>{formatDateForDisplay(item.Month)}</td>
                                                )}
                                                <td className="text-end">{item.Count?.toLocaleString() || 0}</td>
                                              </tr>
                                            )
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-muted text-center">No field analysis data available</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Modal */}
      {fullscreenChart && (
        <div 
          className="modal fade show" 
          style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.8)' }}
          onClick={() => setFullscreenChart(null)}
        >
          <div 
            className="modal-dialog modal-fullscreen"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-content" style={{ backgroundColor: 'transparent', border: 'none' }}>
              <div className="modal-header" style={{ backgroundColor: 'white', borderBottom: '1px solid #dee2e6' }}>
                <h5 className="modal-title">
                  {fullscreenChart.type === 'category' 
                    ? 'Category Trends' 
                    : fullscreenChart.type === 'subcategory'
                    ? 'Subcategory Distribution'
                    : `${fullscreenChart.type} Visualization`}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setFullscreenChart(null)}
                  aria-label="Close"
                ></button>
              </div>
              <div className="modal-body" style={{ backgroundColor: 'white', padding: '20px' }}>
                <Plot
                  data={fullscreenChart.data}
                  layout={{
                    ...fullscreenChart.layout,
                    height: window.innerHeight * 0.8,
                    autosize: true
                  }}
                  config={{ 
                    displayModeBar: true,
                    modeBarButtonsToInclude: ['zoom2d', 'pan2d', 'select2d', 'lasso2d', 'zoomIn2d', 'zoomOut2d', 'autoScale2d', 'resetScale2d', 'toImage', 'fullscreen'],
                    displaylogo: false
                  }}
                  style={{ width: '100%', height: '100%' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
