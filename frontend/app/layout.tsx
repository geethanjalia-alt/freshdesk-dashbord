import type { Metadata } from 'next'
import React from 'react'
import 'bootstrap/dist/css/bootstrap.min.css'
import './globals.css'
import BootstrapClient from './components/BootstrapClient'
import BootstrapIcons from './components/BootstrapIcons'

export const metadata: Metadata = {
  title: 'Dashboard Application',
  description: 'Dashboard application with Flask backend and Next.js frontend',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <BootstrapIcons />
        {children}
        <BootstrapClient />
      </body>
    </html>
  )
}
