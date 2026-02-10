'use client'

interface ViewSelectorProps {
  views: string[]
  selectedView: string
  onViewChange: (view: string) => void
}

// Helper function to format view labels for display
const formatViewLabel = (view: string): string => {
  const labels: { [key: string]: string } = {
    'live': 'Live',
    'last_month': 'Last Month',
    'last_3_months': 'Last 3 Months'
  }
  return labels[view] || view
}

export default function ViewSelector({ views, selectedView, onViewChange }: ViewSelectorProps) {
  return (
    <div className="btn-group view-selector-group" role="group" aria-label="View selection">
      {views.map((viewOption) => (
        <button
          key={viewOption}
          type="button"
          className={`btn view-selector-btn ${selectedView === viewOption ? 'btn-primary' : 'btn-outline-primary'}`}
          onClick={() => onViewChange(viewOption)}
        >
          {formatViewLabel(viewOption)}
        </button>
      ))}
    </div>
  )
}
