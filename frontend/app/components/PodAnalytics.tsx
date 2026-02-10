'use client'

import { useState, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface PodAnalyticsProps {
  podPerformance: any[]
  podResults: any
  selectedView: string
}

type TabType = 'overview' | 'first_response' | 'details'

export default function PodAnalytics({ podPerformance, podResults, selectedView }: PodAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [currentMonthIndex, setCurrentMonthIndex] = useState(0)
  const [showTrend, setShowTrend] = useState(false)
  const [expandedPods, setExpandedPods] = useState<Set<string>>(new Set())
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)

  // Reset month index and trend when view changes
  useEffect(() => {
    setCurrentMonthIndex(0)
    setShowTrend(false)
  }, [selectedView])

  // Get unique months from data (for last_3_months view)
  const uniqueMonths = useMemo(() => {
    if (!podPerformance || podPerformance.length === 0) return []
    const months = new Set<string>()
    podPerformance.forEach(item => {
      if (item.Month) {
        months.add(item.Month)
      }
    })
    return Array.from(months).sort()
  }, [podPerformance])

  // Get current month data to display
  const getCurrentMonthData = () => {
    if (!podPerformance || podPerformance.length === 0) return []
    
    // If trend view is active, aggregate all months
    if (selectedView === 'last_3_months' && showTrend && uniqueMonths.length > 0) {
      // Aggregate data across all months by Pod
      const aggregatedData: { [key: string]: any } = {}
      
      podPerformance.forEach(item => {
        const pod = item.Pod || 'Unknown'
        if (!aggregatedData[pod]) {
          aggregatedData[pod] = {
            Pod: pod,
            Tickets_Count: 0,
            Avg_First_Response_Time: 0,
            SLA_Violation_Percentage: 0,
            responseTimeSum: 0,
            responseTimeCount: 0,
            slaSum: 0,
            slaCount: 0
          }
        }
        
        aggregatedData[pod].Tickets_Count += item.Tickets_Count || 0
        if (item.Avg_First_Response_Time) {
          aggregatedData[pod].responseTimeSum += item.Avg_First_Response_Time
          aggregatedData[pod].responseTimeCount += 1
        }
        if (item.SLA_Violation_Percentage !== undefined && item.SLA_Violation_Percentage !== null) {
          aggregatedData[pod].slaSum += item.SLA_Violation_Percentage
          aggregatedData[pod].slaCount += 1
        }
      })
      
      // Calculate averages
      return Object.values(aggregatedData).map((pod: any) => ({
        Pod: pod.Pod,
        Tickets_Count: pod.Tickets_Count,
        Avg_First_Response_Time: pod.responseTimeCount > 0 
          ? pod.responseTimeSum / pod.responseTimeCount 
          : 0,
        SLA_Violation_Percentage: pod.slaCount > 0 
          ? pod.slaSum / pod.slaCount 
          : 0
      }))
    }
    
    if (selectedView === 'last_3_months' && uniqueMonths.length > 0 && !showTrend) {
      const selectedMonth = uniqueMonths[currentMonthIndex]
      return podPerformance.filter(item => item.Month === selectedMonth)
    }
    
    // For live and last_month, return all data
    return podPerformance
  }

  const currentData = getCurrentMonthData()
  const showNavigation = selectedView === 'last_3_months' && uniqueMonths.length > 1

  const handleMonthChange = (index: number) => {
    if (index >= 0 && index < uniqueMonths.length) {
      setCurrentMonthIndex(index)
      setShowTrend(false) // Disable trend when selecting a specific month
    }
  }

  const handleTrendToggle = () => {
    setShowTrend(!showTrend)
  }

  const togglePodExpansion = (podName: string) => {
    const newExpanded = new Set(expandedPods)
    if (newExpanded.has(podName)) {
      newExpanded.delete(podName)
    } else {
      newExpanded.add(podName)
    }
    setExpandedPods(newExpanded)
  }

  // Format date for display
  const formatDateForDisplay = (dateStr: string | undefined): string => {
    if (!dateStr) {
      const today = new Date()
      return today.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
    }
    if (dateStr.includes('-') && dateStr.length === 7) {
      const [year, month] = dateStr.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, 1)
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
    }
    return dateStr
  }

  // Process data for overview graphs
  const graphData = useMemo(() => {
    if (!currentData || currentData.length === 0) {
      return null
    }

    const sortedData = [...currentData].sort((a, b) => {
      const podA = a.Pod || ''
      const podB = b.Pod || ''
      return podA.localeCompare(podB)
    })

    const podNames = sortedData.map(item => item.Pod || 'Unknown')
    const ticketCounts = sortedData.map(item => item.Tickets_Count || 0)
    const avgResponseTimes = sortedData.map(item => item.Avg_First_Response_Time || 0)
    const slaViolations = sortedData.map(item => item.SLA_Violation_Percentage || 0)

    return {
      podNames,
      ticketCounts,
      avgResponseTimes,
      slaViolations
    }
  }, [currentData])

  // Process data for first response analysis (time trends per pod)
  const timeTrendData = useMemo(() => {
    if (!podResults || typeof podResults !== 'object') return null

    const pods = Object.keys(podResults)
    if (pods.length === 0) return null

    const trendData: { [key: string]: any } = {}
    
    pods.forEach(podName => {
      const podData = podResults[podName]
      if (Array.isArray(podData) && podData.length > 0) {
        // Sort by Month
        const sorted = [...podData].sort((a, b) => {
          const monthA = a.Month || ''
          const monthB = b.Month || ''
          return monthA.localeCompare(monthB)
        })
        
        trendData[podName] = {
          months: sorted.map(item => formatDateForDisplay(item.Month)),
          avgResponseTimes: sorted.map(item => item.Avg_First_Response_Time || 0),
          responseTimeChanges: sorted.map(item => item.Response_Time_Change ?? null)
        }
      }
    })

    return trendData
  }, [podResults])

  // Get pod names for details tab
  const podNames = useMemo(() => {
    if (!podResults || typeof podResults !== 'object') return []
    return Object.keys(podResults).sort()
  }, [podResults])

  if (!graphData && !timeTrendData && podNames.length === 0) {
    return (
      <div className="row mb-4">
        <div className="col-12">
          <div className="card">
            <div className="card-body text-center p-4">
              <p className="text-muted mb-0">No pod analytics data available</p>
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
                  className={`nav-link ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                  type="button"
                >
                  Overview
                </button>
              </li>
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'first_response' ? 'active' : ''}`}
                  onClick={() => setActiveTab('first_response')}
                  type="button"
                >
                  First Response Analysis
                </button>
              </li>
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'details' ? 'active' : ''}`}
                  onClick={() => setActiveTab('details')}
                  type="button"
                >
                  Details
                </button>
              </li>
            </ul>
          </div>

          <div className="card-body">
            {/* Overview Tab */}
            {activeTab === 'overview' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {/* Month Navigation */}
                {showNavigation && (
                  <div className="mb-3">
                    <div className="d-flex gap-2 flex-wrap justify-content-center align-items-center">
                      {uniqueMonths.map((month, index) => (
                        <button
                          key={index}
                          className={`btn btn-sm month-nav-btn ${
                            !showTrend && currentMonthIndex === index 
                              ? 'active' 
                              : ''
                          }`}
                          onClick={() => handleMonthChange(index)}
                          disabled={showTrend}
                        >
                          {formatDateForDisplay(month)}
                        </button>
                      ))}
                      <button
                        className={`btn btn-sm month-nav-btn ${
                          showTrend ? 'active' : ''
                        }`}
                        onClick={handleTrendToggle}
                        style={{
                          backgroundColor: showTrend ? '#1976D2' : 'transparent',
                          color: showTrend ? 'white' : '#1976D2',
                          border: '1px solid #1976D2',
                          fontWeight: showTrend ? '600' : 'normal'
                        }}
                      >
                        Trend (All Months)
                      </button>
                    </div>
                  </div>
                )}

                {graphData ? (
                  <div className="row">
                    {/* Tickets Count by Pod */}
                    <div className="col-12 col-lg-4 mb-4">
                      <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                          <h5 className="mb-0">
                            Tickets Count by Pod
                            {showTrend && <span className="badge bg-primary ms-2">Trend (3 Months)</span>}
                          </h5>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-decoration-none p-0"
                            onClick={() => {
                              const chartData = [{
                                x: graphData.podNames,
                                y: graphData.ticketCounts,
                                type: 'bar',
                                name: 'Ticket Count',
                                marker: { 
                                  color: graphData.ticketCounts.map((count) => {
                                    const maxCount = Math.max(...graphData.ticketCounts)
                                    const intensity = count / maxCount
                                    return `rgba(13, 110, 253, ${0.5 + intensity * 0.5})`
                                  }),
                                  opacity: 0.8
                                },
                                text: graphData.ticketCounts.map(count => count.toString()),
                                textposition: 'auto'
                              }]
                              const chartLayout = {
                                title: '',
                                height: 350,
                                margin: { l: 60, r: 30, t: 30, b: 60 },
                                xaxis: { title: 'Pod', type: 'category' },
                                yaxis: { title: 'Number of Tickets' },
                                hovermode: 'x unified',
                                showlegend: false
                              }
                              setFullscreenChart({ type: 'tickets_count_pod', data: chartData, layout: chartLayout })
                            }}
                            title="Full Screen"
                          >
                            <i className="bi bi-arrows-fullscreen"></i>
                          </button>
                        </div>
                        <div className="card-body">
                          <Plot
                            data={[
                              {
                                x: graphData.podNames,
                                y: graphData.ticketCounts,
                                type: 'bar',
                                name: 'Ticket Count',
                                marker: { 
                                  color: graphData.ticketCounts.map((count) => {
                                    const maxCount = Math.max(...graphData.ticketCounts)
                                    const intensity = count / maxCount
                                    return `rgba(13, 110, 253, ${0.5 + intensity * 0.5})`
                                  }),
                                  opacity: 0.8
                                },
                                text: graphData.ticketCounts.map(count => count.toString()),
                                textposition: 'auto'
                              }
                            ]}
                            layout={{
                              title: '',
                              height: 350,
                              margin: { l: 60, r: 30, t: 30, b: 60 },
                              xaxis: { title: 'Pod', type: 'category' },
                              yaxis: { title: 'Number of Tickets' },
                              hovermode: 'x unified',
                              showlegend: false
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

                    {/* Average First Response Time by Pod */}
                    <div className="col-12 col-lg-4 mb-4">
                      <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                          <h5 className="mb-0">Avg First Response Time by Pod</h5>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-decoration-none p-0"
                            onClick={() => {
                              const chartData = [{
                                x: graphData.podNames,
                                y: graphData.avgResponseTimes,
                                type: 'scatter',
                                mode: 'lines+markers',
                                name: 'Avg Response Time (hrs)',
                                line: { color: '#0d6efd', width: 3 },
                                marker: { color: '#0d6efd', size: 10 },
                                text: graphData.avgResponseTimes.map(time => time.toFixed(2) + ' hrs'),
                                hovertemplate: '<b>%{x}</b><br>Avg Response Time: %{y:.2f} hrs<extra></extra>'
                              }]
                              const chartLayout = {
                                title: '',
                                height: 350,
                                margin: { l: 60, r: 30, t: 30, b: 60 },
                                xaxis: { title: 'Pod', type: 'category' },
                                yaxis: { title: 'Average Response Time (hours)' },
                                hovermode: 'x unified',
                                showlegend: false
                              }
                              setFullscreenChart({ type: 'avg_response_pod', data: chartData, layout: chartLayout })
                            }}
                            title="Full Screen"
                          >
                            <i className="bi bi-arrows-fullscreen"></i>
                          </button>
                        </div>
                        <div className="card-body">
                          <Plot
                            data={[
                              {
                                x: graphData.podNames,
                                y: graphData.avgResponseTimes,
                                type: 'scatter',
                                mode: 'lines+markers',
                                name: 'Avg Response Time (hrs)',
                                line: { color: '#0d6efd', width: 3 },
                                marker: { color: '#0d6efd', size: 10 },
                                text: graphData.avgResponseTimes.map(time => time.toFixed(2) + ' hrs'),
                                hovertemplate: '<b>%{x}</b><br>Avg Response Time: %{y:.2f} hrs<extra></extra>'
                              }
                            ]}
                            layout={{
                              title: '',
                              height: 350,
                              margin: { l: 60, r: 30, t: 30, b: 60 },
                              xaxis: { title: 'Pod', type: 'category' },
                              yaxis: { title: 'Average Response Time (hours)' },
                              hovermode: 'x unified',
                              showlegend: false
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

                    {/* SLA Violation Percentage by Pod */}
                    <div className="col-12 col-lg-4 mb-4">
                      <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                          <h5 className="mb-0">
                            SLA Violation % by Pod
                            {showTrend && <span className="badge bg-primary ms-2">Trend (3 Months)</span>}
                          </h5>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-decoration-none p-0"
                            onClick={() => {
                              const chartData = [{
                                x: graphData.podNames,
                                y: graphData.slaViolations,
                                type: 'scatter',
                                mode: 'lines+markers',
                                name: 'SLA Violation %',
                                line: { color: '#dc3545', width: 3 },
                                marker: { color: '#dc3545', size: 10 },
                                text: graphData.slaViolations.map(violation => violation.toFixed(2) + '%'),
                                hovertemplate: '<b>%{x}</b><br>SLA Violation: %{y:.2f}%<extra></extra>'
                              }]
                              const chartLayout = {
                                title: '',
                                height: 350,
                                margin: { l: 60, r: 30, t: 30, b: 60 },
                                xaxis: { title: 'Pod', type: 'category' },
                                yaxis: { title: 'SLA Violation Percentage (%)' },
                                hovermode: 'x unified',
                                showlegend: false
                              }
                              setFullscreenChart({ type: 'sla_violation_pod', data: chartData, layout: chartLayout })
                            }}
                            title="Full Screen"
                          >
                            <i className="bi bi-arrows-fullscreen"></i>
                          </button>
                        </div>
                        <div className="card-body">
                          <Plot
                            data={[
                              {
                                x: graphData.podNames,
                                y: graphData.slaViolations,
                                type: 'scatter',
                                mode: 'lines+markers',
                                name: 'SLA Violation %',
                                line: { color: '#dc3545', width: 3 },
                                marker: { color: '#dc3545', size: 10 },
                                text: graphData.slaViolations.map(violation => violation.toFixed(2) + '%'),
                                hovertemplate: '<b>%{x}</b><br>SLA Violation: %{y:.2f}%<extra></extra>'
                              }
                            ]}
                            layout={{
                              title: '',
                              height: 350,
                              margin: { l: 60, r: 30, t: 30, b: 60 },
                              xaxis: { title: 'Pod', type: 'category' },
                              yaxis: { title: 'SLA Violation Percentage (%)' },
                              hovermode: 'x unified',
                              showlegend: false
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
                ) : (
                  <p className="text-muted text-center">No data available</p>
                )}
              </div>
            )}

            {/* First Response Analysis Tab */}
            {activeTab === 'first_response' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {timeTrendData && Object.keys(timeTrendData).length > 0 ? (
                  <div className="card">
                    <div className="card-header d-flex justify-content-between align-items-center">
                      <h5 className="mb-0">First Response Time Trends - All Pods</h5>
                      <button
                        type="button"
                        className="btn btn-sm btn-link text-decoration-none p-0"
                        onClick={() => {
                          const chartData = Object.entries(timeTrendData).map(([podName, data], index) => {
                            const colors = [
                              '#0d6efd', '#28a745', '#ffc107', '#dc3545'
                            ]
                            const color = colors[index % colors.length]
                            
                            return {
                              x: data.months,
                              y: data.avgResponseTimes,
                              type: 'bar',
                              name: podName,
                              marker: { color: color },
                              hovertemplate: `<b>${podName}</b><br>Month: %{x}<br>Avg Response Time: %{y:.2f} hrs<extra></extra>`,
                              width: 0.15
                            }
                          })
                          const chartLayout = {
                            title: '',
                            height: 500,
                            margin: { l: 60, r: 60, t: 30, b: 80 },
                            xaxis: { 
                              title: 'Month',
                              type: 'category',
                              tickangle: -45
                            },
                            yaxis: { 
                              title: 'Average Response Time (hours)',
                              side: 'left'
                            },
                            barmode: 'group',
                            bargap: 0.3,
                            hovermode: 'x unified',
                            showlegend: true,
                            legend: {
                              orientation: 'h',
                              y: -0.2,
                              x: 0.5,
                              xanchor: 'center'
                            }
                          }
                          setFullscreenChart({ type: 'first_response_trends_pod', data: chartData, layout: chartLayout })
                        }}
                        title="Full Screen"
                      >
                        <i className="bi bi-arrows-fullscreen"></i>
                      </button>
                    </div>
                    <div className="card-body">
                      <Plot
                        data={Object.entries(timeTrendData).map(([podName, data], index) => {
                          // Different colors for each pod
                          const colors = [
                            '#0d6efd', // Blue
                            '#28a745', // Green
                            '#ffc107', // Yellow/Orange
                            '#dc3545'  // Red
                          ]
                          const color = colors[index % colors.length]
                          
                          return {
                            x: data.months,
                            y: data.avgResponseTimes,
                            type: 'bar',
                            name: podName,
                            marker: { color: color },
                            hovertemplate: `<b>${podName}</b><br>Month: %{x}<br>Avg Response Time: %{y:.2f} hrs<extra></extra>`,
                            width: 0.15
                          }
                        })}
                        layout={{
                          title: '',
                          height: 500,
                          margin: { l: 60, r: 60, t: 30, b: 80 },
                          xaxis: { 
                            title: 'Month',
                            type: 'category',
                            tickangle: -45
                          },
                          yaxis: { 
                            title: 'Average Response Time (hours)',
                            side: 'left'
                          },
                          barmode: 'group',
                          bargap: 0.3,
                          hovermode: 'x unified',
                          showlegend: true,
                          legend: {
                            orientation: 'h',
                            y: -0.2,
                            x: 0.5,
                            xanchor: 'center'
                          }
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
                ) : (
                  <p className="text-muted text-center">No time trend data available</p>
                )}
              </div>
            )}

            {/* Details Tab */}
            {activeTab === 'details' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {podNames.length > 0 ? (
                  podNames
                    .filter(podName => Array.isArray(podResults[podName]))
                    .map(podName => {
                      const podData = podResults[podName]
                      const isExpanded = expandedPods.has(podName)
                      const sortedData = [...podData].sort((a, b) => {
                        const monthA = a.Month || ''
                        const monthB = b.Month || ''
                        return monthA.localeCompare(monthB)
                      })

                      return (
                        <div key={podName} className="card mb-3">
                          <div 
                            className="card-header d-flex justify-content-between align-items-center"
                            style={{ cursor: 'pointer' }}
                            onClick={() => togglePodExpansion(podName)}
                          >
                            <h6 className="mb-0">{podName}</h6>
                            <span>{isExpanded ? '▲' : '▼'}</span>
                          </div>
                          {isExpanded && (
                            <div className="card-body">
                              <div className="table-responsive">
                                <table className="table table-striped table-hover">
                                  <thead>
                                    <tr>
                                      <th>Month</th>
                                      <th>Tickets Count</th>
                                      <th>MoM Change</th>
                                      <th>Avg First Response Time (hrs)</th>
                                      <th>Time Change</th>
                                      <th>SLA Violation %</th>
                                      <th>SLA Change</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {sortedData.map((item: any, index: number) => (
                                      <tr key={index}>
                                        <td>{formatDateForDisplay(item.Month)}</td>
                                        <td>{item.Tickets_Count?.toLocaleString() || 'N/A'}</td>
                                        <td>
                                          {item.Tickets_Change !== null && item.Tickets_Change !== undefined && !isNaN(item.Tickets_Change) ? (
                                            <span className={item.Tickets_Change >= 0 ? 'text-danger' : 'text-success'}>
                                              {item.Tickets_Change >= 0 ? '↑' : '↓'} {Math.abs(item.Tickets_Change).toFixed(0)}
                                            </span>
                                          ) : (
                                            <span className="text-muted">-</span>
                                          )}
                                        </td>
                                        <td>{item.Avg_First_Response_Time?.toFixed(2) || 'N/A'}</td>
                                        <td>
                                          {item.Response_Time_Change !== null && item.Response_Time_Change !== undefined && !isNaN(item.Response_Time_Change) ? (
                                            <span className={item.Response_Time_Change >= 0 ? 'text-danger' : 'text-success'}>
                                              {item.Response_Time_Change >= 0 ? '↑' : '↓'} {Math.abs(item.Response_Time_Change).toFixed(2)}
                                            </span>
                                          ) : (
                                            <span className="text-muted">-</span>
                                          )}
                                        </td>
                                        <td>{item.SLA_Violation_Percentage?.toFixed(2) || '0.00'}%</td>
                                        <td>
                                          {item.SLA_Violation_Change !== null && item.SLA_Violation_Change !== undefined && !isNaN(item.SLA_Violation_Change) ? (
                                            <span className={item.SLA_Violation_Change >= 0 ? 'text-danger' : 'text-success'}>
                                              {item.SLA_Violation_Change >= 0 ? '↑' : '↓'} {Math.abs(item.SLA_Violation_Change).toFixed(2)}%
                                            </span>
                                          ) : (
                                            <span className="text-muted">-</span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })
                ) : (
                  <p className="text-muted text-center">No details data available</p>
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
          style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.8)', position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 9999 }}
          onClick={() => setFullscreenChart(null)}
        >
          <div 
            className="modal-dialog modal-fullscreen"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-content" style={{ backgroundColor: 'transparent', border: 'none' }}>
              <div className="modal-header" style={{ backgroundColor: 'white', borderBottom: '1px solid #dee2e6' }}>
                <h5 className="modal-title">
                  {fullscreenChart.type === 'tickets_count_pod' 
                    ? 'Tickets Count by Pod' 
                    : fullscreenChart.type === 'avg_response_pod'
                    ? 'Avg First Response Time by Pod'
                    : fullscreenChart.type === 'sla_violation_pod'
                    ? 'SLA Violation % by Pod'
                    : fullscreenChart.type === 'first_response_trends_pod'
                    ? 'First Response Time Trends - All Pods'
                    : 'Chart'}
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
                    height: typeof window !== 'undefined' ? window.innerHeight * 0.8 : 600,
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
