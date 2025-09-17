'use client';

import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

const ChatPanel = ({ messages, onSendMessage, userPreferences, currentUserId }) => {
  const [inputMessage, setInputMessage] = useState('');
  const [showTranslationSettings, setShowTranslationSettings] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState(userPreferences.preferredLanguage);
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(userPreferences.autoTranslate);
  const [languages, setLanguages] = useState([]);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Load supported languages
  useEffect(() => {
    const loadLanguages = async () => {
      try {
        const response = await axios.get(`${BACKEND_URL}/api/languages`);
        setLanguages(response.data.languages);
      } catch (error) {
        console.error('Failed to load languages:', error);
        setLanguages([
          { code: 'en', name: 'English' },
          { code: 'es', name: 'Spanish' },
          { code: 'fr', name: 'French' },
          { code: 'de', name: 'German' },
          { code: 'zh', name: 'Chinese' },
          { code: 'ja', name: 'Japanese' }
        ]);
      }
    };

    loadLanguages();
  }, []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    
    if (inputMessage.trim()) {
      onSendMessage(inputMessage);
      setInputMessage('');
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e);
    }
  };

  const translateMessage = async (text, targetLang) => {
    try {
      const response = await axios.post(`${BACKEND_URL}/api/translate`, {
        text: text,
        targetLanguage: targetLang
      });
      return response.data.translatedText;
    } catch (error) {
      console.error('Translation error:', error);
      return text;
    }
  };

  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const MessageBubble = ({ message, isOwn }) => {
    const [showTranslation, setShowTranslation] = useState(false);
    const [translatedText, setTranslatedText] = useState('');
    const [isTranslating, setIsTranslating] = useState(false);

    const handleTranslate = async () => {
      if (!showTranslation && !translatedText) {
        setIsTranslating(true);
        const translated = await translateMessage(message.message, targetLanguage);
        setTranslatedText(translated);
        setIsTranslating(false);
      }
      setShowTranslation(!showTranslation);
    };

    return (
      <div className={`message ${isOwn ? 'own' : ''}`}>
        <div className="message-bubble">
          <div className="message-text">
            {message.message}
          </div>
          
          {/* Show auto-translated text if available */}
          {message.translatedMessage && message.translatedMessage !== message.message && (
            <div className="translated-text">
              🌐 {message.translatedMessage}
            </div>
          )}
          
          {/* Show manual translation */}
          {showTranslation && translatedText && translatedText !== message.message && (
            <div className="translated-text">
              🔄 {translatedText}
            </div>
          )}
        </div>
        
        <div className="message-meta">
          <span className="message-author">{message.userName}</span>
          <span className="message-time">{formatTime(message.timestamp)}</span>
          
          {/* Translation button for messages from others */}
          {!isOwn && (
            <button
              onClick={handleTranslate}
              className="translate-btn"
              disabled={isTranslating}
              title="Translate message"
            >
              {isTranslating ? '⏳' : showTranslation ? '🌐' : '🔄'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="chat-section">
      <div className="chat-header">
        <div className="chat-title">Chat</div>
        <button
          onClick={() => setShowTranslationSettings(!showTranslationSettings)}
          className="translation-toggle"
          title="Translation Settings"
        >
          🌐 Settings
        </button>
      </div>

      {/* Translation Settings */}
      {showTranslationSettings && (
        <div className="translation-settings">
          <div className="setting-group">
            <label htmlFor="targetLanguage">Translate to:</label>
            <select
              id="targetLanguage"
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              className="language-select"
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>
          
          <div className="setting-group">
            <label>
              <input
                type="checkbox"
                checked={autoTranslateEnabled}
                onChange={(e) => setAutoTranslateEnabled(e.target.checked)}
              />
              Auto-translate incoming messages
            </label>
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="no-messages">
            <p>No messages yet. Start the conversation! 💬</p>
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              isOwn={message.userId === currentUserId}
            />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="chat-input-container">
        <form onSubmit={handleSendMessage} className="chat-input-wrapper">
          <textarea
            ref={inputRef}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message..."
            className="chat-input"
            rows={1}
            disabled={!onSendMessage}
          />
          <button
            type="submit"
            className="send-button"
            disabled={!inputMessage.trim()}
            title="Send message"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </form>
        
        {autoTranslateEnabled && (
          <div className="auto-translate-notice">
            🌐 Auto-translation enabled for {languages.find(l => l.code === targetLanguage)?.name}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatPanel;