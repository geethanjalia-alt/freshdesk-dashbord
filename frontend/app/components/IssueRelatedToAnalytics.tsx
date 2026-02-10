'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface IssueRelatedToAnalyticsProps {
  selectedView: string
}

export default function IssueRelatedToAnalytics({ selectedView }: IssueRelatedToAnalyticsProps) {
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)
  const todayDate = new Date().toISOString().split('T')[0]

  // Fetch data when view changes
  useEffect(() => {
    const dataType = getDataType(selectedView)
    setLoading(true)
    axios.get(`http://127.0.0.1:5000/api/data/issue_related_to_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const responseData = res.data?.results || []
        setData(Array.isArray(responseData) ? responseData : [])
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching issue related to analytics:', err)
        setData([])
        setLoading(false)
      })
  }, [selectedView, todayDate])

  if (loading) {
    return (
      <div className="col-12 mb-4" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="card-body text-center p-4" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="spinner-border" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="col-12 mb-4" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="card-body text-center p-4" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <p className="text-muted mb-0">No issue related to data available</p>
          </div>
        </div>
      </div>
    )
  }

  // Aggregate data by issue_related_to (sum across months if applicable)
  const aggregatedData = data.reduce((acc: any, item: any) => {
    const key = item.issue_category || 'Not Specified'
    if (!acc[key]) {
      acc[key] = {
        issue_related_to: key,
        Tickets_Count: 0,
        Avg_First_Response_Time: 0,
        SLA_Violation_Percentage: 0,
        count: 0
      }
    }
    acc[key].Tickets_Count += item.Tickets_Count || 0
    acc[key].Avg_First_Response_Time += item.Avg_First_Response_Time || 0
    acc[key].SLA_Violation_Percentage += item.SLA_Violation_Percentage || 0
    acc[key].count += 1
    return acc
  }, {})

  // Calculate averages and get top 10
  const processedData = Object.values(aggregatedData)
    .map((item: any) => ({
      ...item,
      Avg_First_Response_Time: item.count > 0 ? item.Avg_First_Response_Time / item.count : 0,
      SLA_Violation_Percentage: item.count > 0 ? item.SLA_Violation_Percentage / item.count : 0
    }))
    .sort((a: any, b: any) => b.Tickets_Count - a.Tickets_Count)
    .slice(0, 10)

  // Prepare data for pie chart
  const issueTypes = processedData.map(item => item.issue_related_to || 'Unknown')
  const counts = processedData.map(item => item.Tickets_Count || 0)

  return (
    <div className="col-12 mb-4" style={{ height: '100%', display: 'flex', flexDirection: 'column', width: '100%' }}>
      <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column', margin: 0 }}>
        <div className="card-header d-flex justify-content-between align-items-center">
          <h5 className="mb-0">Ticket Distribution by Issue Type</h5>
          <button
            type="button"
            className="btn btn-sm btn-link text-decoration-none p-0"
            onClick={() => {
              const chartData = [{
                values: counts,
                labels: issueTypes,
                type: 'pie',
                hole: 0.4,
                textinfo: 'percent+label',
                textposition: 'inside',
                marker: {
                  colors: [
                    '#0d6efd', '#28a745', '#ffc107', '#dc3545', '#6f42c1',
                    '#20c997', '#fd7e14', '#e83e8c', '#17a2b8', '#6c757d'
                  ]
                }
              }]
              const chartLayout = {
                title: 'Ticket Distribution by Issue Type',
                height: 400,
                margin: { l: 20, r: 20, t: 30, b: 20 },
                showlegend: true,
                legend: {
                  orientation: 'h',
                  y: -0.2,
                  x: 0.5,
                  xanchor: 'center'
                }
              }
              setFullscreenChart({ type: 'issue_type_distribution', data: chartData, layout: chartLayout })
            }}
            title="Full Screen"
          >
            <i className="bi bi-arrows-fullscreen"></i>
          </button>
        </div>
        <div className="card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Plot
            data={[{
              values: counts,
              labels: issueTypes,
              type: 'pie',
              hole: 0.4, // Donut chart
              textinfo: 'percent+label',
              textposition: 'inside',
              marker: {
                colors: [
                  '#0d6efd', // Blue
                  '#28a745', // Green
                  '#ffc107', // Yellow/Orange
                  '#dc3545', // Red
                  '#6f42c1', // Purple
                  '#20c997', // Teal
                  '#fd7e14', // Orange
                  '#e83e8c', // Pink
                  '#17a2b8', // Cyan
                  '#6c757d'  // Gray
                ]
              }
            }]}
            layout={{
              title: '',
              height: 400,
              margin: { l: 20, r: 20, t: 30, b: 20 },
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
                <h5 className="modal-title">Ticket Distribution by Issue Type</h5>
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
