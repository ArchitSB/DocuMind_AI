import { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import './DocumentList.css'

function formatTime(isoString) {
  const date = new Date(isoString)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function DocumentList({ refreshKey }) {
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await axios.get('/api/documents')
      setDocuments(res.data.documents || [])
      setError(null)
    } catch (err) {
      setError('Failed to load documents')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments, refreshKey])

  return (
    <div className="document-list">
      <div className="document-list-header">
        <span>Documents</span>
        <span className="doc-count">{documents.length}</span>
      </div>

      {loading && <p className="doc-status">Loading...</p>}
      {error && <p className="doc-status error">{error}</p>}
      {!loading && !error && documents.length === 0 && (
        <p className="doc-status">No documents yet</p>
      )}

      <ul className="doc-items">
        {documents.map((doc) => (
          <li key={doc.docId} className="doc-item">
            <div className="doc-name" title={doc.fileName}>
              {doc.fileName}
            </div>
            <div className="doc-meta">
              <span>{doc.chunksStored} chunks</span>
              <span className="doc-dot">·</span>
              <span>{formatTime(doc.uploadedAt)}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default DocumentList
