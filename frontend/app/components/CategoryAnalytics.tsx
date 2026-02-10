'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface CategoryAnalyticsProps {
  selectedView: string
}

export default function CategoryAnalytics({ selectedView }: CategoryAnalyticsProps) {
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const todayDate = new Date().toISOString().split('T')[0]

  // Fetch data when view changes
  useEffect(() => {
    const dataType = getDataType(selectedView)
    setLoading(true)
    axios.get(`http://127.0.0.1:5000/api/data/category_counts?run_date=${todayDate}&data_type=${dataType}&top_n=10`)
      .then(res => {
        const responseData = res.data?.results || []
        setData(Array.isArray(responseData) ? responseData : [])
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching category counts:', err)
        setData([])
        setLoading(false)
      })
  }, [selectedView, todayDate])

  if (loading) {
    return (
      <div className="col-12 col-lg-6 mb-4">
        <div className="card">
          <div className="card-body text-center p-4">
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
      <div className="col-12 col-lg-6 mb-4">
        <div className="card">
          <div className="card-body text-center p-4">
            <p className="text-muted mb-0">No category data available</p>
          </div>
        </div>
      </div>
    )
  }

  // Prepare data for pie chart
  const categories = data.map(item => item.Category || 'Unknown')
  const counts = data.map(item => item.Count || 0)

  return (
    <div className="col-12 col-lg-6 mb-4">
      <div className="card">
        <div className="card-header">
          <h5 className="mb-0">Ticket Distribution by Category</h5>
        </div>
        <div className="card-body">
          <Plot
            data={[{
              values: counts,
              labels: categories,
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
              height: 500,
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
    </div>
  )
}
