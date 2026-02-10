'use client'

import { useState, useEffect } from 'react'
import Navbar from './components/Navbar'
import PodSelector from './components/PodSelector'
import ViewSelector from './components/ViewSelector'
import SummaryBox from './components/SummaryBox'
import FirstResponseAnalytics from './components/FirstResponseAnalytics'
import IssueRelatedToAnalytics from './components/IssueRelatedToAnalytics'
import PodAnalytics from './components/PodAnalytics'
import ClientAnalytics from './components/ClientAnalytics'
import IssueAnalysis from './components/IssueAnalysis'
import axios from 'axios'
import { getDataType } from './utils/dataType'

export default function Home() {
  const [view, setView] = useState(['live', 'last_month', 'last_3_months'])
  const [selectedView, setSelectedView] = useState('live')
  const todayDate = new Date().toISOString().split('T')[0]
  const [podPerformance, setPodPerformance] = useState<any[]>([])
  const [podResults, setPodResults] = useState<any>({})

  useEffect(() => {
    const dataType = getDataType(selectedView)
    axios.get(`http://127.0.0.1:5000/api/data/pod_analytics?run_date=${todayDate}&data_type=${dataType}`)
      .then(res => {
        // Extract pod_performance and results from response
        const podPerf = res.data?.pod_performance || []
        const results = res.data?.results || {}
        setPodPerformance(Array.isArray(podPerf) ? podPerf : [])
        setPodResults(results)
      })
      .catch(err => {
        console.error('Error fetching pod analytics:', err)
        setPodPerformance([])
        setPodResults({})
      })
  }, [selectedView, todayDate])

  return (
    <>
      {/* Navigation */}
      <Navbar />
      
      <div className="dashboard-container">
        {/* Header Section */}
        <div className="dashboard-header section">
          <div className="header-content" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '1rem' }}>
            <h1 className="dashboard-title" style={{ marginBottom: 0 }}>
              Omni Success Dashboard
            </h1>
            <span style={{ 
              backgroundColor: '#1976D2', 
              color: 'white', 
              padding: '0.25rem 0.75rem', 
              borderRadius: '20px', 
              fontSize: '0.85rem',
              fontWeight: 500
            }}>
              Lead: Anurag Khare
            </span>
          </div>
          <div className="view-selector-wrapper" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end' }}>
            <ViewSelector 
              views={view} 
              selectedView={selectedView} 
              onViewChange={setSelectedView} 
            />
          </div>
        </div>

      {/* Pods Section */}
      <div className="dashboard-section">
        <PodSelector selectedView={selectedView} />
      </div>

      {/* Performance Overview Section */}
      <div id="summary" className="dashboard-section section">
        <h2 className="section-title">
          <span className="section-icon">📊</span>
          Tickets Overview
        </h2>
        <div className="performance-content">
          {/* Summary Section */}
          <SummaryBox selectedView={selectedView} showMonthlyDashboard={false} />
          
          {/* Monthly Performance Dashboard and Ticket Distribution - Side by Side */}
          <div className="row mb-4 g-0" style={{ display: 'flex', alignItems: 'stretch', marginLeft: 0, marginRight: 0 }}>
            <div className="col-lg-8" style={{ display: 'flex', paddingRight: 0 }}>
              <SummaryBox selectedView={selectedView} showMonthlyDashboard={true} showSummary={false} />
            </div>
            <div className="col-lg-4" style={{ display: 'flex', paddingLeft: 0 }}>
              <IssueRelatedToAnalytics selectedView={selectedView} />
            </div>
          </div>
          
          <FirstResponseAnalytics selectedView={selectedView} />
        </div>
      </div>

      {/* Pod Analytics Section */}
      <div id="pod-performance" className="dashboard-section section">
        <h2 className="section-title">
          <span className="section-icon">👥</span>
          Pod Performance Analytics
        </h2>
        <PodAnalytics podPerformance={podPerformance} podResults={podResults} selectedView={selectedView} />
      </div>

      {/* Client Analytics Section */}
      <div id="client-performance" className="dashboard-section section">
        <h2 className="section-title">
          <span className="section-icon">🏢</span>
          Client Performance Overview
        </h2>
        <ClientAnalytics selectedView={selectedView} />
      </div>

      {/* Issue Analysis Section */}
      <div id="issue-analysis" className="dashboard-section section">
        <h2 className="section-title">
          <span className="section-icon">🏷️</span>
          Issue Analysis
        </h2>
        <IssueAnalysis selectedView={selectedView} />
      </div>
      </div>
    </>
  )
}
