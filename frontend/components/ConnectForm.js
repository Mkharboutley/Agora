'use client';

import React, { useState, useEffect } from 'react';
import axios from 'axios';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

const ConnectForm = ({ onJoinCall, isConnecting }) => {
  const [channelName, setChannelName] = useState('');
  const [userName, setUserName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en');
  const [autoTranslate, setAutoTranslate] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [languages, setLanguages] = useState([]);

  useEffect(() => {
    // Load supported languages
    const loadLanguages = async () => {
      try {
        const response = await axios.get(`${BACKEND_URL}/api/languages`);
        setLanguages(response.data.languages);
      } catch (error) {
        console.error('Failed to load languages:', error);
        // Fallback languages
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

  const generateToken = async (channel, uid = 0) => {
    try {
      const response = await axios.post(`${BACKEND_URL}/api/token/generate`, {
        channelName: channel,
        uid: uid,
        role: 1
      });
      return response.data;
    } catch (error) {
      console.error('Token generation error:', error);
      throw new Error(error.response?.data?.detail || 'Failed to generate token');
    }
  };

  const validateInput = () => {
    setError('');

    if (!channelName.trim()) {
      setError('Channel name is required');
      return false;
    }

    if (channelName.length > 64) {
      setError('Channel name must be less than 64 characters');
      return false;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(channelName)) {
      setError('Channel name can only contain letters, numbers, underscores, and hyphens');
      return false;
    }

    return true;
  };

  const handleConnect = async (e) => {
    e.preventDefault();
    
    if (!validateInput()) {
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const uid = Math.floor(Math.random() * 1000000);
      const tokenData = await generateToken(channelName.trim(), uid);
      
      const userPreferences = {
        userName: userName.trim() || 'Anonymous',
        preferredLanguage,
        autoTranslate
      };

      onJoinCall(tokenData, userPreferences);
    } catch (err) {
      console.error('Connection error:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="connect-form-container">
      <div className="connect-form">
        <div className="form-header">
          <h1>Join Video Call</h1>
          <p>Start or join a video call with real-time translation</p>
        </div>

        <form onSubmit={handleConnect}>
          <div className="input-group">
            <label htmlFor="userName">Your Name</label>
            <input
              type="text"
              id="userName"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Enter your name"
              maxLength={50}
            />
          </div>

          <div className="input-group">
            <label htmlFor="channelName">Channel Name *</label>
            <input
              type="text"
              id="channelName"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Enter channel name"
              required
              maxLength={64}
              pattern="[a-zA-Z0-9_-]+"
              disabled={isLoading}
            />
          </div>

          <div className="input-group">
            <label htmlFor="preferredLanguage">Preferred Language</label>
            <select
              id="preferredLanguage"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <div className="checkbox-group">
            <input
              type="checkbox"
              id="autoTranslate"
              checked={autoTranslate}
              onChange={(e) => setAutoTranslate(e.target.checked)}
            />
            <label htmlFor="autoTranslate">
              Enable automatic message translation
            </label>
          </div>

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          <button 
            type="submit" 
            disabled={isLoading || isConnecting || !channelName.trim()}
            className="join-button"
          >
            {isLoading || isConnecting ? 'Connecting...' : 'Join Call'}
          </button>
        </form>

        <div className="form-footer">
          <p>
            • Up to 3 participants with screen sharing<br/>
            • Real-time chat with translation<br/>
            • Live captions with multi-language support
          </p>
        </div>
      </div>
    </div>
  );
};

export default ConnectForm;