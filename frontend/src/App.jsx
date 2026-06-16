import { useState, useCallback } from 'react'
import FileUpload from './components/FileUpload'
import DocumentList from './components/DocumentList'
import ChatWindow from './components/ChatWindow'
import './App.css'

function App() {
  const [refreshKey, setRefreshKey] = useState(0)

  const handleUploadComplete = useCallback(() => {
    setRefreshKey((k) => k + 1)
  }, [])

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1 className="logo">
            DocuMind <span className="logo-accent">AI</span>
          </h1>
          <p className="tagline">// chat with your documents</p>
        </div>

        <FileUpload onUploadComplete={handleUploadComplete} />
        <DocumentList refreshKey={refreshKey} />
      </aside>

      <main className="chat-area">
        <ChatWindow />
      </main>
    </div>
  )
}

export default App
