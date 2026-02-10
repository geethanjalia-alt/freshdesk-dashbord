'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface SummaryBoxProps {
  selectedView: string
  showMonthlyDashboard?: boolean
  showSummary?: boolean
}

export default function SummaryBox({ selectedView, showMonthlyDashboard = true, showSummary = true }: SummaryBoxProps) {
  const [summaryData, setSummaryData] = useState<any[]>([])
  const [agentPerformanceData, setAgentPerformanceData] = useState<any[]>([])
  const [issueTypeData, setIssueTypeData] = useState<any[]>([])
  const [currentMonthIndex, setCurrentMonthIndex] = useState(0)
  const [showTrend, setShowTrend] = useState(false)
  const [loading, setLoading] = useState(true)
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)
  const todayDate = new Date().toISOString().split('T')[0]

  // Reset month index and trend when view changes
  useEffect(() => {
    setCurrentMonthIndex(0)
    setShowTrend(false)
  }, [selectedView])

  // Fetch data when view changes
  useEffect(() => {
    const dataType = getDataType(selectedView)
    axios.get(`http://127.0.0.1:5000/api/data/summary_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const responseData = res.data
        let summary: any[] = []
        if (responseData && responseData.summary !== undefined && responseData.summary !== null) {
          if (Array.isArray(responseData.summary)) {
            summary = responseData.summary
          } else if (typeof responseData.summary === 'object') {
            // For live data, it's a single object, convert to array
            summary = [responseData.summary]
          }
        }
        
        // Normalize agent_performance to always be an array
        const agentPerf = Array.isArray(responseData?.agent_performance) 
          ? responseData.agent_performance 
          : (responseData?.agent_performance ? [responseData.agent_performance] : [])
        
        setSummaryData(summary)
        setAgentPerformanceData(agentPerf)
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching data:', err.response?.data?.error || err.message || 'Failed to fetch data')
        setSummaryData([])
        setAgentPerformanceData([])
        setLoading(false)
      })
    
    // Fetch issue type data from issue_related_to_analytics
    axios.get(`http://127.0.0.1:5000/api/data/issue_related_to_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const responseData = res.data?.results || []
        const dataArray = Array.isArray(responseData) ? responseData : []
        setIssueTypeData(dataArray)
      })
      .catch(err => {
        console.error('Error fetching issue related to analytics:', err)
        setIssueTypeData([])
      })
  }, [selectedView, todayDate])

  // Get current summary data to display
  const getCurrentSummary = () => {
    if (summaryData.length === 0) return null
    
    // If trend view is active, aggregate all months
    if (selectedView === 'last_3_months' && showTrend && summaryData.length > 0) {
      // Aggregate data across all months
      const aggregated = {
        Total_Tickets: 0,
        Avg_First_Response_Time: 0,
        SLA_Violation_Percentage: 0,
        weightedResponseTimeSum: 0,  // Sum of (avg * ticket_count) for weighted average
        weightedSlaSum: 0,  // Sum of (sla% * ticket_count) for weighted average
        Month: 'Trend (3 Months)',
        Ticket_Change: null,
        Response_Time_Change: null,
        SLA_Change: null
      }
      
      summaryData.forEach((summary: any) => {
        const ticketCount = summary.Total_Tickets || 0
        aggregated.Total_Tickets += ticketCount
        
        // Weighted sum for response time (weight by ticket count)
        if (summary.Avg_First_Response_Time && ticketCount > 0) {
          aggregated.weightedResponseTimeSum += summary.Avg_First_Response_Time * ticketCount
        }
        
        // Weighted sum for SLA (weight by ticket count)
        if (summary.SLA_Violation_Percentage !== undefined && summary.SLA_Violation_Percentage !== null && ticketCount > 0) {
          aggregated.weightedSlaSum += summary.SLA_Violation_Percentage * ticketCount
        }
      })
      
      // Calculate weighted averages (total weighted sum / total tickets)
      aggregated.Avg_First_Response_Time = aggregated.Total_Tickets > 0 
        ? aggregated.weightedResponseTimeSum / aggregated.Total_Tickets 
        : 0
      aggregated.SLA_Violation_Percentage = aggregated.Total_Tickets > 0 
        ? aggregated.weightedSlaSum / aggregated.Total_Tickets 
        : 0
      
      return aggregated
    }
    
    if (selectedView === 'last_3_months' && !showTrend) {
      return summaryData[currentMonthIndex] || summaryData[0]
    }
    // For live and last_month, return the first (and only) item
    return summaryData[0]
  }

  const currentSummary = getCurrentSummary()
  const showNavigation = selectedView === 'last_3_months' && summaryData.length > 1

  const handleMonthChange = (index: number) => {
    if (index >= 0 && index < summaryData.length) {
      setCurrentMonthIndex(index)
      setShowTrend(false) // Disable trend when selecting a specific month
    }
  }

  const handleTrendToggle = () => {
    setShowTrend(!showTrend)
  }

  // Get top issue category for current month
  const getTopIssueCategory = (): { issue_category: string; Tickets_Count: number } | null => {
    if (issueTypeData.length === 0) return null
    
    let filteredData = issueTypeData
    
    // If trend view is active, use all months (no filtering)
    // If we have monthly data and a current month selected (not trend), filter by month
    if (selectedView === 'last_3_months' && summaryData.length > 0 && currentSummary && !showTrend) {
      const currentMonth = currentSummary.Month
      if (currentMonth) {
        filteredData = issueTypeData.filter((item: any) => item.Month === currentMonth)
      }
    }
    // If trend is active, filteredData already contains all months, so no filtering needed
    
    // Aggregate data by issue_category for the filtered period
    const aggregatedData = filteredData.reduce((acc: any, item: any) => {
      const key = item.issue_category || 'Not Specified'
      if (!acc[key]) {
        acc[key] = {
          issue_category: key,
          Tickets_Count: 0
        }
      }
      acc[key].Tickets_Count += item.Tickets_Count || 0
      return acc
    }, {})
    
    // Get top issue category
    const sorted = (Object.values(aggregatedData) as Array<{ issue_category: string; Tickets_Count: number }>).sort((a, b) => b.Tickets_Count - a.Tickets_Count)
    
    return sorted.length > 0 ? sorted[0] : null
  }

  const topIssueCategory = getTopIssueCategory()

  if (!currentSummary && !loading) {
    return null
  }

  if (loading) {
    return (
      <div className="row mb-4">
        <div className="col-12">
          <div className="text-center p-4">
            <div className="spinner-border" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Format date for display (just the date, no time)
  const formatDateForDisplay = (dateStr: string | undefined): string => {
    if (!dateStr) {
      const today = new Date()
      return today.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
    }
    // If it's in YYYY-MM format (e.g., "2025-10"), convert to readable format
    if (dateStr.includes('-') && dateStr.length === 7) {
      const [year, month] = dateStr.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, 1)
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
    }
    // If it's a full date string with time, extract just the date part (YYYY-MM-DD)
    if (dateStr.includes('T')) {
      const dateOnly = dateStr.split('T')[0]
      // Convert YYYY-MM-DD to readable format
      const [year, month, day] = dateOnly.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    }
    // If it's already just a date string (YYYY-MM-DD), format it
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const [year, month, day] = dateStr.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    }
    // Return as is if it's already formatted
    return dateStr
  }

  return (
    <div className={showSummary ? "row mb-4" : ""} style={!showSummary ? { height: '100%', display: 'flex', flexDirection: 'column', width: '100%', margin: 0 } : {}}>
      {showSummary && (
        <div className="col-12">
          <div className="card">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                Summary
                {showTrend && <span className="badge bg-primary ms-2">Trend (3 Months)</span>}
              </h5>
              {showNavigation && (
              <div className="d-flex gap-2 flex-wrap align-items-center">
                {summaryData.map((summary, index) => (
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
                    {formatDateForDisplay(summary.Month) || `Month ${index + 1}`}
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
            )}
          </div>
          <div className="card-body">
            <div className="row">
              <div className="col-md-3 mb-3">
                <div className="metric-card">
                  <div className="metric-label">Total Tickets</div>
                  <div className="metric-value">{currentSummary.Total_Tickets?.toLocaleString() || 'N/A'}</div>
                  {currentSummary.Ticket_Change !== null && currentSummary.Ticket_Change !== undefined && (
                    <small className={`d-block mt-2 ${currentSummary.Ticket_Change >= 0 ? 'text-success' : 'text-danger'}`}>
                      {currentSummary.Ticket_Change >= 0 ? '↑' : '↓'} {Math.abs(currentSummary.Ticket_Change?.toFixed(0) || 0)} from previous
                    </small>
                  )}
                </div>
              </div>
              <div className="col-md-3 mb-3">
                <div className="metric-card">
                  <div className="metric-label">Avg First Response Time</div>
                  <div className="metric-value">{currentSummary.Avg_First_Response_Time?.toFixed(2) || 'N/A'} hrs</div>
                  {currentSummary.Response_Time_Change !== null && currentSummary.Response_Time_Change !== undefined && (
                    <small className={`d-block mt-2 ${currentSummary.Response_Time_Change <= 0 ? 'text-success' : 'text-danger'}`}>
                      {currentSummary.Response_Time_Change <= 0 ? '↓' : '↑'} {Math.abs(currentSummary.Response_Time_Change?.toFixed(2) || 0)} hrs from previous
                    </small>
                  )}
                </div>
              </div>
              <div className="col-md-3 mb-3">
                <div className="metric-card">
                  <div className="metric-label">SLA Violation Percentage</div>
                  <div className="metric-value">{currentSummary.SLA_Violation_Percentage?.toFixed(2) || 'N/A'}%</div>
                  {currentSummary.SLA_Change !== null && currentSummary.SLA_Change !== undefined && (
                    <small className={`d-block mt-2 ${currentSummary.SLA_Change <= 0 ? 'text-success' : 'text-danger'}`}>
                      {currentSummary.SLA_Change <= 0 ? '↓' : '↑'} {Math.abs(currentSummary.SLA_Change?.toFixed(2) || 0)}% from previous
                    </small>
                  )}
                </div>
              </div>
              <div className="col-md-3 mb-3">
                <div className="metric-card">
                  <div className="metric-label">Top Issue Category</div>
                  <div className="metric-value">
                    {topIssueCategory ? (
                      <>
                        {(topIssueCategory as any).issue_category || 'N/A'}
                        <small className="d-block mt-1 text-muted" style={{ fontSize: '0.75rem' }}>
                          {((topIssueCategory as any).Tickets_Count || 0).toLocaleString()} tickets
                        </small>
                      </>
                    ) : (
                      'N/A'
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Monthly Performance Dashboard */}
      {showMonthlyDashboard && summaryData.length > 0 && (
        <div className={showSummary ? "col-12" : ""} style={!showSummary ? { height: '100%', display: 'flex', flexDirection: 'column', width: '100%' } : {}}>
          <div className="card" style={!showSummary ? { height: '100%', display: 'flex', flexDirection: 'column', margin: 0 } : {}}>
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">Performance Dashboard</h5>
              <button
                type="button"
                className="btn btn-sm btn-link text-decoration-none p-0"
                onClick={() => {
                  const chartData = [
                    {
                      x: summaryData.map(s => formatDateForDisplay(s.Month)),
                      y: summaryData.map(s => s.Total_Tickets || 0),
                      type: 'bar',
                      marker: { color: '#0d6efd', opacity: 0.7 },
                      name: 'Total Tickets (Bar)'
                    },
                    {
                      x: summaryData.map(s => formatDateForDisplay(s.Month)),
                      y: summaryData.map(s => s.Total_Tickets || 0),
                      type: 'scatter',
                      mode: 'lines+markers',
                      marker: { color: '#ffc107', size: 10 },
                      line: { color: '#ffc107', width: 2 },
                      name: 'Total Tickets (Line)',
                      yaxis: 'y'
                    }
                  ]
                  const chartLayout = {
                    title: 'Total Tickets Trend',
                    height: !showSummary ? 350 : 300,
                    margin: { l: 50, r: 20, t: 20, b: 50 },
                    xaxis: { title: 'Timeline' },
                    yaxis: { title: 'Number of Tickets' },
                    showlegend: false
                  }
                  setFullscreenChart({ type: 'total_tickets', data: chartData, layout: chartLayout })
                }}
                title="Full Screen"
              >
                <i className="bi bi-arrows-fullscreen"></i>
              </button>
            </div>
            <div className="card-body" style={!showSummary ? { flex: 1, display: 'flex', flexDirection: 'column' } : {}}>
              <div className="row" style={!showSummary ? { flex: 1 } : {}}>
                <div className="col-md-6 mb-4">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <h6 className="mb-0">Total Tickets Trend</h6>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-decoration-none p-0"
                      onClick={() => {
                        const chartData = [
                          {
                            x: summaryData.map(s => formatDateForDisplay(s.Month)),
                            y: summaryData.map(s => s.Total_Tickets || 0),
                            type: 'bar',
                            marker: { color: '#0d6efd', opacity: 0.7 },
                            name: 'Total Tickets (Bar)'
                          },
                          {
                            x: summaryData.map(s => formatDateForDisplay(s.Month)),
                            y: summaryData.map(s => s.Total_Tickets || 0),
                            type: 'scatter',
                            mode: 'lines+markers',
                            marker: { color: '#ffc107', size: 10 },
                            line: { color: '#ffc107', width: 2 },
                            name: 'Total Tickets (Line)',
                            yaxis: 'y'
                          }
                        ]
                        const chartLayout = {
                          title: 'Total Tickets Trend',
                          height: !showSummary ? 350 : 300,
                          margin: { l: 50, r: 20, t: 20, b: 50 },
                          xaxis: { title: 'Timeline' },
                          yaxis: { title: 'Number of Tickets' },
                          showlegend: false
                        }
                        setFullscreenChart({ type: 'total_tickets', data: chartData, layout: chartLayout })
                      }}
                      title="Full Screen"
                    >
                      <i className="bi bi-arrows-fullscreen"></i>
                    </button>
                  </div>
                  <Plot
                      data={[
                        {
                          x: summaryData.map(s => formatDateForDisplay(s.Month)),
                          y: summaryData.map(s => s.Total_Tickets || 0),
                          type: 'bar',
                          marker: { color: '#0d6efd', opacity: 0.7 },
                          name: 'Total Tickets (Bar)'
                        },
                        {
                          x: summaryData.map(s => formatDateForDisplay(s.Month)),
                          y: summaryData.map(s => s.Total_Tickets || 0),
                          type: 'scatter',
                          mode: 'lines+markers',
                          marker: { color: '#ffc107', size: 10 },
                          line: { color: '#ffc107', width: 2 },
                          name: 'Total Tickets (Line)',
                          yaxis: 'y'
                        }
                      ]}
                      layout={{
                        title: '',
                        height: !showSummary ? 350 : 300,
                        margin: { l: 50, r: 20, t: 20, b: 50 },
                        xaxis: { title: 'Timeline' },
                        yaxis: { title: 'Number of Tickets' },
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
                  <div className="col-md-6 mb-4">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h6 className="mb-0">First Response Time Trend</h6>
                      <button
                        type="button"
                        className="btn btn-sm btn-link text-decoration-none p-0"
                        onClick={() => {
                          const chartData = [{
                            x: summaryData.map(s => formatDateForDisplay(s.Month)),
                            y: summaryData.map(s => s.Avg_First_Response_Time || 0),
                            type: 'bar',
                            marker: { color: '#198754' },
                            text: summaryData.map(s => (s.Avg_First_Response_Time || 0).toFixed(1)),
                            textposition: 'auto',
                            name: 'Avg Response Time (hrs)'
                          }]
                          const chartLayout = {
                            title: 'First Response Time Trend',
                            height: !showSummary ? 350 : 300,
                            margin: { l: 50, r: 20, t: 20, b: 50 },
                            xaxis: { title: 'Timeline' },
                            yaxis: { title: 'Response Time (hours)' },
                            showlegend: false
                          }
                          setFullscreenChart({ type: 'first_response_time', data: chartData, layout: chartLayout })
                        }}
                        title="Full Screen"
                      >
                        <i className="bi bi-arrows-fullscreen"></i>
                      </button>
                    </div>
                    <Plot
                      data={[
                        {
                          x: summaryData.map(s => formatDateForDisplay(s.Month)),
                          y: summaryData.map(s => s.Avg_First_Response_Time || 0),
                          type: 'bar',
                          marker: { color: '#198754' },
                          text: summaryData.map(s => (s.Avg_First_Response_Time || 0).toFixed(1)),
                          textposition: 'auto',
                          name: 'Avg Response Time (hrs)'
                        }
                      ]}
                      layout={{
                        title: '',
                        height: !showSummary ? 350 : 300,
                        margin: { l: 50, r: 20, t: 20, b: 50 },
                        xaxis: { title: 'Timeline' },
                        yaxis: { title: 'Response Time (hours)' },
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
          </div>
      
      )}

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
                  {fullscreenChart.type === 'total_tickets' 
                    ? 'Total Tickets Trend' 
                    : fullscreenChart.type === 'first_response_time'
                    ? 'First Response Time Trend'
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
