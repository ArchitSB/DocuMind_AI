import { useState } from 'react'
import './MessageBubble.css'

function MessageBubble({ role, content, sources }) {
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const isUser = role === 'user'

  return (
    <div className={`message-row ${isUser ? 'user' : 'ai'}`}>
      <div className={`message-bubble ${isUser ? 'user' : 'ai'}`}>
        <div className="message-content">{content}</div>

        {!isUser && sources && sources.length > 0 && (
          <div className="sources">
            <button
              className="sources-toggle"
              onClick={() => setSourcesOpen((o) => !o)}
            >
              <span className={`caret ${sourcesOpen ? 'open' : ''}`}>▸</span>
              Sources ({sources.length})
            </button>

            {sourcesOpen && (
              <ul className="sources-list">
                {sources.map((source, i) => (
                  <li key={i} className="source-item">
                    <div className="source-header">
                      <span className="source-file">{source.fileName}</span>
                      <span className="source-score">
                        {Math.round(Number(source.relevanceScore) * 100)}% match
                      </span>
                    </div>
                    <p className="source-preview">{source.preview}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default MessageBubble
