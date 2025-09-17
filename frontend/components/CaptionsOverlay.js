'use client';

import React from 'react';

const CaptionsOverlay = ({ caption }) => {
  if (!caption) return null;

  return (
    <div className="captions-overlay">
      <div className="caption-text">
        {caption.originalText}
      </div>
      
      {caption.translatedText && caption.translatedText !== caption.originalText && (
        <div className="caption-translation">
          🌐 {caption.translatedText}
        </div>
      )}
      
      <div className="caption-meta">
        <small>User {caption.userId} • {caption.language}</small>
      </div>
    </div>
  );
};

export default CaptionsOverlay;