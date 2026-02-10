'use client'

import { useEffect } from 'react'

export default function Navbar() {
  useEffect(() => {
    // Smooth scroll behavior for anchor links
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      const link = target.closest('a[href^="#"]')
      if (link) {
        e.preventDefault()
        const href = link.getAttribute('href')
        if (href && href !== '#') {
          const element = document.querySelector(href)
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        }
      }
    }

    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [])

  return (
    <nav className="navbar navbar-expand-lg navbar-dark mb-4">
      <div className="container">
        <a className="navbar-brand" href="#">
          Omni Success Dashboard
        </a>
        <button 
          className="navbar-toggler" 
          type="button" 
          data-bs-toggle="collapse" 
          data-bs-target="#navbarNav"
          aria-controls="navbarNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>
        <div className="collapse navbar-collapse" id="navbarNav">
          <ul className="navbar-nav ms-auto">
            <li className="nav-item">
              <a className="nav-link" href="#summary">
                <i className="bi bi-graph-up me-1"></i> Tickets Overview
              </a>
            </li>
            <li className="nav-item">
              <a className="nav-link" href="#pod-performance">
                <i className="bi bi-people me-1"></i> Pod Performance Analytics
              </a>
            </li>
            <li className="nav-item">
              <a className="nav-link" href="#client-performance">
                <i className="bi bi-building me-1"></i> Client Performance Overview
              </a>
            </li>
            <li className="nav-item">
              <a className="nav-link" href="#issue-analysis">
                <i className="bi bi-tag me-1"></i> Issue Analysis
              </a>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  )
}
