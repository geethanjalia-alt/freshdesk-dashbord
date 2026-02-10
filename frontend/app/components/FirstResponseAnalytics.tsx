'use client'

import { useEffect, useState, useMemo } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface FirstResponseAnalyticsProps {
  selectedView: string
}

export default function FirstResponseAnalytics({ selectedView }: FirstResponseAnalyticsProps) {
  const [data, setData] = useState<any[] | { results?: any[] } | null | undefined>(null)
  const [loading, setLoading] = useState(true)
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)
  const todayDate = new Date().toISOString().split('T')[0]

  // Fetch data when view changes
  useEffect(() => {
    const dataType = getDataType(selectedView)
    setLoading(true)
    axios.get(`http://127.0.0.1:5000/api/data/first_response_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        // Handle both { results: [...] } and direct array responses
        const responseData = res.data?.results || res.data || []
        setData(responseData)
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching first response analytics:', err)
        setData([])
        setLoading(false)
      })
  }, [selectedView, todayDate])
  // Process data for first response time ranges (1-hour bins)
  const timeRangeData = useMemo(() => {
    // Handle both array and object with results property
    let dataArray: any[] = []
    if (Array.isArray(data)) {
      dataArray = data
    } else if (data && typeof data === 'object' && 'results' in data) {
      dataArray = Array.isArray(data.results) ? data.results : []
    }
    
    if (!dataArray || dataArray.length === 0) return null

    // Filter out NaN/null values and invalid data
    const validData = dataArray.filter((item: any) => 
      item && 
      typeof item['First Response time (in hrs)'] === 'number' && 
      !isNaN(item['First Response time (in hrs)']) &&
      item['First Response time (in hrs)'] !== null
    )

    if (validData.length === 0) return null

    // Define custom time ranges
    const timeRanges = [
      { key: '<1', label: '<1 hr', min: 0, max: 1 },
      { key: '1-2', label: '1-2 hrs', min: 1, max: 2 },
      { key: '2-4', label: '2-4 hrs', min: 2, max: 4 },
      { key: '4-8', label: '4-8 hrs', min: 4, max: 8 },
      { key: '8-24', label: '8-24 hrs', min: 8, max: 24 },
      { key: '>24', label: '>24 hrs', min: 24, max: Infinity }
    ]
    
    // Group by custom time ranges
    const timeRangeGroups: { [key: string]: number[] } = {}
    
    validData.forEach((item: any) => {
      const slaValue = item['First Response time (in hrs)']
      
      // Determine which range this value falls into
      let rangeKey = '>24' // default to >24 hrs
      for (const range of timeRanges) {
        if (slaValue >= range.min && (range.max === Infinity || slaValue < range.max)) {
          rangeKey = range.key
          break
        }
      }
      
      if (!timeRangeGroups[rangeKey]) {
        timeRangeGroups[rangeKey] = []
      }
      timeRangeGroups[rangeKey].push(slaValue)
    })

    // Calculate statistics for each time range (in order)
    const rangeStats = timeRanges.map(range => {
      const values = timeRangeGroups[range.key] || []
      
      if (values.length === 0) {
        return {
          rangeKey: range.key,
          rangeLabel: range.label,
          min: null,
          max: null,
          avg: null,
          median: null,
          q1: null,
          q3: null,
          count: 0
        }
      }
      
      const count = values.length
      const sorted = [...values].sort((a, b) => a - b)
      const min = sorted[0]
      const max = sorted[sorted.length - 1]
      const avg = values.reduce((a, b) => a + b, 0) / values.length
      const median = sorted[Math.floor(sorted.length / 2)]
      const q1Index = Math.floor(sorted.length / 4)
      const q3Index = Math.floor(sorted.length * 3 / 4)
      const q1 = sorted[q1Index]
      const q3 = sorted[q3Index]

      return {
        rangeKey: range.key,
        rangeLabel: range.label,
        min,
        max,
        avg,
        median,
        q1,
        q3,
        count
      }
    })

    return rangeStats
  }, [data])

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

  if (!timeRangeData || timeRangeData.length === 0) {
    return (
      <div className="row mb-4">
        <div className="col-12">
          <div className="card">
            <div className="card-body text-center p-4">
              <p className="text-muted mb-0">No first response analytics data available</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Prepare data for the graph with ranges (only show ranges with data)
  const rangesWithData = timeRangeData.filter(stat => stat.count > 0)
  const rangeLabels = rangesWithData.map(stat => stat.rangeLabel)
  const countValues = rangesWithData.map(stat => stat.count)
  const avgValues = rangesWithData.map(stat => stat.avg!)

  return (
    <div className="row mb-4">
      <div className="col-12">
        <div className="card">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h5 className="mb-0">First Response Time Distribution</h5>
            <button
              type="button"
              className="btn btn-sm btn-link text-decoration-none p-0"
              onClick={() => {
                const chartData = [
                  {
                    x: rangeLabels,
                    y: countValues,
                    type: 'bar',
                    name: 'Ticket Count',
                    marker: { color: '#0d6efd', opacity: 0.7 },
                    text: countValues.map(count => count.toString()),
                    textposition: 'auto'
                  },
                  {
                    x: rangeLabels,
                    y: avgValues,
                    type: 'scatter',
                    mode: 'lines+markers',
                    name: 'Average Response Time (hrs)',
                    line: { color: '#ffc107', width: 3 },
                    marker: { color: '#ffc107', size: 8 },
                    yaxis: 'y2'
                  }
                ]
                const chartLayout = {
                  title: '',
                  height: 500,
                  margin: { l: 60, r: 60, t: 30, b: 80 },
                  xaxis: { 
                    title: 'First Response Time Range (hours)',
                    type: 'category',
                    tickangle: -45
                  },
                  yaxis: { 
                    title: 'Number of Tickets',
                    side: 'left'
                  },
                  yaxis2: {
                    title: 'Avg Response Time (hours)',
                    overlaying: 'y',
                    side: 'right'
                  },
                  hovermode: 'x unified',
                  showlegend: true,
                  legend: {
                    orientation: 'h',
                    y: -0.3,
                    x: 0.5,
                    xanchor: 'center'
                  }
                }
                setFullscreenChart({ type: 'first_response_distribution', data: chartData, layout: chartLayout })
              }}
              title="Full Screen"
            >
              <i className="bi bi-arrows-fullscreen"></i>
            </button>
          </div>
          <div className="card-body">
            <Plot
              data={[
                // Count of tickets in each range (bar chart)
                {
                  x: rangeLabels,
                  y: countValues,
                  type: 'bar',
                  name: 'Ticket Count',
                  marker: { color: '#0d6efd', opacity: 0.7 },
                  text: countValues.map(count => count.toString()),
                  textposition: 'auto'
                },
                // Average line
                {
                  x: rangeLabels,
                  y: avgValues,
                  type: 'scatter',
                  mode: 'lines+markers',
                  name: 'Average Response Time (hrs)',
                  line: { color: '#ffc107', width: 3 },
                  marker: { color: '#ffc107', size: 8 },
                  yaxis: 'y2'
                }
              ]}
              layout={{
                title: '',
                height: 500,
                margin: { l: 80, r: 80, t: 30, b: 100 },
                xaxis: { 
                  title: 'First Response Time Range (hours)',
                  type: 'category',
                  tickangle: -45
                },
                yaxis: { 
                  title: 'Number of Tickets',
                  side: 'left'
                },
                yaxis2: {
                  title: 'Avg Response Time (hours)',
                  overlaying: 'y',
                  side: 'right'
                },
                hovermode: 'x unified',
                showlegend: true,
                legend: {
                  orientation: 'h',
                  y: -0.25,
                  x: 0.5,
                  xanchor: 'center'
                },
                autosize: true,
                bargap: 0.3
              }}
              config={{ 
                displayModeBar: true,
                modeBarButtonsToInclude: ['zoom2d', 'pan2d', 'select2d', 'lasso2d', 'zoomIn2d', 'zoomOut2d', 'autoScale2d', 'resetScale2d', 'toImage', 'fullscreen'],
                displaylogo: false,
                responsive: true
              }}
              style={{ width: '100%', height: '500px' }}
            />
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
                <h5 className="modal-title">First Response Time Distribution</h5>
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
