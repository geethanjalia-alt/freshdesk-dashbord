'use client'

import { useEffect, useState, useRef } from 'react'
import axios from 'axios'

export interface PodData {
  lead: string
  members: string[]
  client_count?: number
  clients?: string[]  // Changed to array
  clients_raw?: string  // Raw string as backup
}

interface PodSelectorProps {
  selectedView?: string
}

export default function PodSelector({ selectedView }: PodSelectorProps) {
  const [pods, setPods] = useState<{ [key: string]: PodData }>({})
  const [loading, setLoading] = useState(true)
  const [selectedPod, setSelectedPod] = useState<string | null>(null)
  const podDetailsRef = useRef<HTMLDivElement>(null)
  
  // Fetch pod structure from API - reload when selectedView changes
  useEffect(() => {
    setLoading(true)
    axios.get('http://127.0.0.1:5000/api/data/pod_structure')
      .then(res => {
        console.log('Pod structure API response:', res.data)
        if (res.data && res.data.pods) {
          console.log('Setting pods:', res.data.pods)
          setPods(res.data.pods)
        } else {
          console.warn('No pods data in response:', res.data)
        }
        setLoading(false)
      })
      .catch(err => {
        console.error('Error fetching pod structure:', err)
        console.error('Error details:', err.response?.data || err.message)
        setLoading(false)
        // Fallback to empty pods on error
        setPods({})
      })
  }, [selectedView])

  useEffect(() => {
    console.log(pods)
  }, [pods])
  
  // Sort pods in order: Pod 1, Pod 2, Pod 3, Pod 4
  const sortedPods = Object.entries(pods).sort(([a], [b]) => {
    const podOrder: { [key: string]: number } = {
      'Pod 1': 1,
      'Pod 2': 2,
      'Pod 3': 3,
      'Pod 4': 4
    }
    return (podOrder[a] || 999) - (podOrder[b] || 999)
  })
  
  const handlePodClick = (pod: string) => {
    if (selectedPod === pod) {
      setSelectedPod(null)
    } else {
      setSelectedPod(pod)
    }
  }
  
  // Handle click outside to close pod details
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (selectedPod && podDetailsRef.current && !podDetailsRef.current.contains(event.target as Node)) {
        // Check if click is not on a pod icon
        const target = event.target as HTMLElement
        const isPodIcon = target.closest('[data-pod-icon]')
        if (!isPodIcon) {
          setSelectedPod(null)
        }
      }
    }
    
    if (selectedPod) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [selectedPod])

  if (loading) {
    return (
      <div className="pods-section">
        <h3 className="pods-title">PODS</h3>
        <div className="pods-grid">
          <div className="text-center p-4">Loading pod structure...</div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="pods-section">
        <h3 className="pods-title">
          PODS
        </h3>
        <div className="pods-grid">
          {sortedPods.length === 0 ? (
            <div className="text-center p-4">No pod data available</div>
          ) : (
            sortedPods.map(([podName, podData]) => (
              <div
                key={podName}
                data-pod-icon
                onClick={() => handlePodClick(podName)}
                className={`pod-card ${selectedPod === podName ? 'pod-card-active' : ''}`}
              >

                <div className="pod-name">{podName}</div>
                <div className="pod-lead-name">{podData.lead}</div>
                <div className="pod-count">{podData.members.length + 1} members</div>
                {podData.client_count && podData.client_count > 0 && (
                  <div className="pod-client-count">{podData.client_count} clients</div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
      
      {selectedPod && pods[selectedPod] && (
        <div className="pod-details-container" ref={podDetailsRef}>
          <div className="pod-details-card">
            <div className="pod-details-header">
              <h4 className="pod-details-title">
                <span className="pod-badge">⚡</span>
                {selectedPod} Team Details
              </h4>
            </div>
            <div className="pod-details-body">
              <div className="pod-lead-section">
                <div className="pod-lead-badge">Team Lead</div>
                <div className="pod-lead-name">{pods[selectedPod].lead}</div>
              </div>
              <div className="pod-members-section">
                <div className="pod-members-header">
                  <span className="pod-members-icon">👤</span>
                  <span className="pod-members-title">Team Members ({pods[selectedPod].members.length})</span>
                </div>
                <div className="pod-members-grid">
                  {pods[selectedPod].members.map((member, index) => (
                    <div key={index} className="pod-member-item">
                      <span className="member-avatar">👤</span>
                      <span className="member-name">{member}</span>
                    </div>
                  ))}
                </div>
              </div>
              {pods[selectedPod].clients && pods[selectedPod].clients.length > 0 && (
                <div className="pod-clients-section">
                  <div className="pod-clients-header">
                    <span className="pod-clients-icon">🏢</span>
                    <span className="pod-clients-title">Clients ({pods[selectedPod].clients.length})</span>
                  </div>
                  <div className="pod-clients-list">
                    {pods[selectedPod].clients.map((client, index) => (
                      <span key={index} className="pod-client-tag">
                        {client}
                        {index < pods[selectedPod].clients!.length - 1 && <span className="client-separator">,</span>}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
