import { useState, useRef, useCallback } from 'react'
import axios from 'axios'
import './FileUpload.css'

function FileUpload({ onUploadComplete }) {
  const [isDragging, setIsDragging] = useState(false)
  const [status, setStatus] = useState('idle') // idle | uploading | success | error
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const inputRef = useRef(null)

  const uploadFile = useCallback(
    async (file) => {
      if (!file) return
      if (file.type !== 'application/pdf') {
        setStatus('error')
        setError('Only PDF files are allowed')
        return
      }

      setStatus('uploading')
      setProgress(0)
      setError(null)
      setResult(null)

      const formData = new FormData()
      formData.append('file', file)

      try {
        const res = await axios.post('/api/ingest', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (e) => {
            if (e.total) {
              setProgress(Math.round((e.loaded * 100) / e.total))
            }
          },
        })

        setStatus('success')
        setResult(res.data.document)
        onUploadComplete?.()
      } catch (err) {
        setStatus('error')
        setError(err.response?.data?.error || 'Upload failed')
      }
    },
    [onUploadComplete]
  )

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault()
      setIsDragging(false)
      const file = e.dataTransfer.files?.[0]
      uploadFile(file)
    },
    [uploadFile]
  )

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    uploadFile(file)
    e.target.value = ''
  }

  return (
    <div className="file-upload">
      <div
        className={`drop-zone ${isDragging ? 'dragging' : ''} ${status}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          onChange={handleFileSelect}
          hidden
        />

        {status === 'idle' && (
          <>
            <div className="drop-icon">+</div>
            <p className="drop-text">Drop PDF here or click to browse</p>
          </>
        )}

        {status === 'uploading' && (
          <>
            <p className="drop-text">Uploading &amp; ingesting...</p>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="progress-text">{progress}%</p>
          </>
        )}

        {status === 'success' && result && (
          <>
            <div className="drop-icon success">✓</div>
            <p className="drop-text success-text">{result.fileName}</p>
            <p className="meta-text">{result.chunksStored} chunks stored</p>
            <button
              className="reset-btn"
              onClick={(e) => {
                e.stopPropagation()
                setStatus('idle')
                setResult(null)
              }}
            >
              Upload another
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="drop-icon error">✕</div>
            <p className="drop-text error-text">{error}</p>
            <button
              className="reset-btn"
              onClick={(e) => {
                e.stopPropagation()
                setStatus('idle')
                setError(null)
              }}
            >
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default FileUpload
