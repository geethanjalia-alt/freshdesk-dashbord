'use client'

import { useState, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import axios from 'axios'
import { getDataType } from '../utils/dataType'

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false })

interface ClientAnalyticsProps {
  selectedView: string
}

type TabType = 'charts' | 'summary' | 'details'

export default function ClientAnalytics({ selectedView }: ClientAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<TabType>('charts')
  const [clientPerformance, setClientPerformance] = useState<any[]>([])
  const [clientResults, setClientResults] = useState<any>({})
  const [closedTicketsByClient, setClosedTicketsByClient] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [fullscreenChart, setFullscreenChart] = useState<{ type: string; data: any; layout: any } | null>(null)
  const todayDate = new Date().toISOString().split('T')[0]
  const [expandedClients, setExpandedClients] = useState<Set<string>>(new Set())

  // Fetch client analytics data
  useEffect(() => {
    const dataType = getDataType(selectedView)
    setLoading(true)
    
    // Fetch client analytics
    axios.get(`http://127.0.0.1:5000/api/data/client_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        console.log('res.data')
        console.log(res.data)
        const clientPerf = res.data?.client_performance || []
        const results = res.data?.results || {}
        setClientPerformance(Array.isArray(clientPerf) ? clientPerf : [])
        setClientResults(results)
      })
      .catch(err => {
        console.error('Error fetching client analytics:', err)
        setClientPerformance([])
        setClientResults({})
      })

    // Fetch closed tickets by client
    axios.get(`http://127.0.0.1:5000/api/data/closed_tickets_analytics_by_client?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        const results = res.data?.results || {}
        setClosedTicketsByClient(results)
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching closed tickets by client:', err)
        setClosedTicketsByClient({})
        setLoading(false)
      })
  }, [selectedView])

  useEffect(() => {
    console.log('clientPerformance')
    console.log(clientPerformance)
  }, [clientPerformance])

  useEffect(() => {
    console.log('clientResults')
    console.log(clientResults)
  }, [clientResults])

  useEffect(() => {
    console.log('closedTicketsByClient')
    console.log(closedTicketsByClient)
  }, [closedTicketsByClient])

  const toggleClientExpansion = (clientName: string) => {
    const newExpanded = new Set(expandedClients)
    if (newExpanded.has(clientName)) {
      newExpanded.delete(clientName)
    } else {
      newExpanded.add(clientName)
    }
    setExpandedClients(newExpanded)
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

  // Get top 10 clients by total tickets
  const top10Clients = useMemo(() => {
    if (!clientPerformance || clientPerformance.length === 0) return []
    return [...clientPerformance]
      .sort((a, b) => (b.Total_Tickets || 0) - (a.Total_Tickets || 0))
      .slice(0, 10)
      .map(client => client.client || 'Unknown')
  }, [clientPerformance])

  // Process data for charts (bar charts for top 10 clients)
  const chartDataForTop10 = useMemo(() => {
    if (!clientPerformance || clientPerformance.length === 0 || top10Clients.length === 0) return null

    const top10Data = clientPerformance
      .filter((client: any) => top10Clients.includes(client.client))
      .sort((a: any, b: any) => (b.Total_Tickets || 0) - (a.Total_Tickets || 0))

    return {
      clientNames: top10Data.map((client: any) => client.client || 'Unknown'),
      totalTickets: top10Data.map((client: any) => client.Total_Tickets || 0),
      closedTickets: top10Data.map((client: any) => client.Closed_Tickets || 0)
    }
  }, [clientPerformance, top10Clients])

  // Get client names for details tab
  const clientNames = useMemo(() => {
    if (!clientResults || typeof clientResults !== 'object') return []
    return Object.keys(clientResults).sort()
  }, [clientResults])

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
                  className={`nav-link ${activeTab === 'charts' ? 'active' : ''}`}
                  onClick={() => setActiveTab('charts')}
                  type="button"
                >
                  Charts
                </button>
              </li>
              <li className="nav-item" role="presentation">
                <button
                  className={`nav-link ${activeTab === 'summary' ? 'active' : ''}`}
                  onClick={() => setActiveTab('summary')}
                  type="button"
                >
                  Summary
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
            {/* Charts Tab */}
            {activeTab === 'charts' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {chartDataForTop10 ? (
                  <div className="row">
                    {/* Combined Double Bar Graph */}
                    <div className="col-12 mb-4">
                      <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                          <h5 className="mb-0">Top 10 Clients - Ticket Distribution</h5>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-decoration-none p-0"
                            onClick={() => {
                              const chartData = [
                                {
                                  x: chartDataForTop10.clientNames,
                                  y: chartDataForTop10.totalTickets,
                                  type: 'bar',
                                  name: 'Total Tickets',
                                  marker: { 
                                    color: 'rgba(13, 110, 253, 0.8)'
                                  },
                                  text: chartDataForTop10.totalTickets.map(count => count.toLocaleString()),
                                  textposition: 'auto'
                                },
                                {
                                  x: chartDataForTop10.clientNames,
                                  y: chartDataForTop10.closedTickets,
                                  type: 'bar',
                                  name: 'Closed Tickets',
                                  marker: { 
                                    color: 'rgba(40, 167, 69, 0.8)'
                                  },
                                  text: chartDataForTop10.closedTickets.map(count => count.toLocaleString()),
                                  textposition: 'auto'
                                }
                              ]
                              const chartLayout = {
                                title: 'Top 10 Clients - Ticket Distribution',
                                height: 500,
                                margin: { l: 60, r: 30, t: 30, b: 100 },
                                xaxis: { 
                                  title: 'Client',
                                  type: 'category',
                                  tickangle: -45
                                },
                                yaxis: { 
                                  title: 'Number of Tickets'
                                },
                                hovermode: 'x unified',
                                showlegend: true,
                                legend: {
                                  orientation: 'h',
                                  y: -0.2,
                                  x: 0.5,
                                  xanchor: 'center'
                                },
                                barmode: 'group'
                              }
                              setFullscreenChart({ type: 'top_clients_combined', data: chartData, layout: chartLayout })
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
                                x: chartDataForTop10.clientNames,
                                y: chartDataForTop10.totalTickets,
                                type: 'bar',
                                name: 'Total Tickets',
                                marker: { 
                                  color: 'rgba(13, 110, 253, 0.8)'
                                },
                                text: chartDataForTop10.totalTickets.map(count => count.toLocaleString()),
                                textposition: 'auto'
                              },
                              {
                                x: chartDataForTop10.clientNames,
                                y: chartDataForTop10.closedTickets,
                                type: 'bar',
                                name: 'Closed Tickets',
                                marker: { 
                                  color: 'rgba(40, 167, 69, 0.8)'
                                },
                                text: chartDataForTop10.closedTickets.map(count => count.toLocaleString()),
                                textposition: 'auto'
                              }
                            ]}
                            layout={{
                              title: '',
                              height: 500,
                              margin: { l: 60, r: 30, t: 30, b: 100 },
                              xaxis: { 
                                title: 'Client',
                                type: 'category',
                                tickangle: -45
                              },
                              yaxis: { 
                                title: 'Number of Tickets'
                              },
                              hovermode: 'x unified',
                              showlegend: true,
                              legend: {
                                orientation: 'h',
                                y: -0.2,
                                x: 0.5,
                                xanchor: 'center'
                              },
                              barmode: 'group'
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
                  <p className="text-muted text-center">No chart data available</p>
                )}
              </div>
            )}

            {/* Summary Tab */}
            {activeTab === 'summary' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {clientPerformance.length > 0 ? (
                  <div className="table-responsive">
                    <table className="table table-striped table-hover">
                      <thead>
                        <tr>
                          <th>Client</th>
                          <th className="text-end">Total Tickets</th>
                          <th className="text-end">Closed Tickets</th>
                          <th className="text-end">Closed %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clientPerformance.map((client: any, index: number) => (
                          <tr key={index}>
                            <td>{client.client || 'Unknown'}</td>
                            <td className="text-end">{client.Total_Tickets?.toLocaleString() || 0}</td>
                            <td className="text-end">{client.Closed_Tickets?.toLocaleString() || 0}</td>
                            <td className="text-end">{client.Closed_Percentage?.toFixed(2) || '0.00'}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-muted text-center">No summary data available</p>
                )}
              </div>
            )}

            {/* Details Tab */}
            {activeTab === 'details' && (
              <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                {clientNames.length > 0 ? (
                  clientNames
                    .filter(clientName => Array.isArray(clientResults[clientName]))
                    .map(clientName => {
                      const clientData = clientResults[clientName]
                      const isExpanded = expandedClients.has(clientName)
                      const sortedData = [...clientData].sort((a, b) => {
                        const monthA = a.Month || ''
                        const monthB = b.Month || ''
                        return monthA.localeCompare(monthB)
                      })

                      // Get closed tickets by issue owner for this client
                      const closedByOwner = closedTicketsByClient[clientName] || []

                      return (
                        <div key={clientName} className="card mb-3">
                          <div 
                            className="card-header d-flex justify-content-between align-items-center"
                            style={{ cursor: 'pointer' }}
                            onClick={() => toggleClientExpansion(clientName)}
                          >
                            <h6 className="mb-0">{clientName}</h6>
                            <span>{isExpanded ? '▲' : '▼'}</span>
                          </div>
                          {isExpanded && (
                            <div className="card-body">
                              {/* Monthly Performance Table */}
                              <div className="mb-4">
                                <h6 className="mb-3">Monthly Ticket Performance</h6>
                                <div className="table-responsive">
                                  <table className="table table-striped table-hover">
                                    <thead>
                                      <tr>
                                        <th>Month</th>
                                        <th className="text-end">Total Tickets</th>
                                        <th className="text-end">MoM Change</th>
                                        <th className="text-end">Closed Tickets</th>
                                        <th className="text-end">MoM Change</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sortedData.map((item: any, index: number) => (
                                        <tr key={index}>
                                          <td>{formatDateForDisplay(item.Month)}</td>
                                          <td className="text-end">{item.Total_Tickets?.toLocaleString() || 'N/A'}</td>
                                          <td className="text-end">
                                            {item.Total_Change !== null && item.Total_Change !== undefined && !isNaN(item.Total_Change) ? (
                                              <span className={item.Total_Change >= 0 ? 'text-danger' : 'text-success'}>
                                                {item.Total_Change >= 0 ? '↑' : '↓'} {Math.abs(item.Total_Change).toFixed(0)}
                                              </span>
                                            ) : (
                                              <span className="text-muted">-</span>
                                            )}
                                          </td>
                                          <td className="text-end">{item.Closed_Tickets?.toLocaleString() || 'N/A'}</td>
                                          <td className="text-end">
                                            {item.Closed_Change !== null && item.Closed_Change !== undefined && !isNaN(item.Closed_Change) ? (
                                              <span className={item.Closed_Change >= 0 ? 'text-danger' : 'text-success'}>
                                                {item.Closed_Change >= 0 ? '↑' : '↓'} {Math.abs(item.Closed_Change).toFixed(0)}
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

                              {/* Closed Tickets by Issue Owner Table */}
                              {closedByOwner.length > 0 && (
                                <div>
                                  <h6 className="mb-3">Closed Tickets by Issue Owner</h6>
                                  <div className="table-responsive">
                                    <table className="table table-striped table-hover">
                                      <thead>
                                        <tr>
                                          <th>Issue Owner</th>
                                          <th className="text-end">Closed Tickets</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {closedByOwner.map((item: any, index: number) => (
                                          <tr key={index}>
                                            <td>{item.issue_owner || 'Not Specified'}</td>
                                            <td className="text-end">{item.Closed_Tickets?.toLocaleString() || 0}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}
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
                  {fullscreenChart.type === 'top_clients_combined' 
                    ? 'Top 10 Clients - Ticket Distribution' 
                    : fullscreenChart.type === 'top_clients_total' 
                    ? 'Top 10 Clients - Total Tickets' 
                    : fullscreenChart.type === 'top_clients_closed'
                    ? 'Top 10 Clients - Closed Tickets'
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
