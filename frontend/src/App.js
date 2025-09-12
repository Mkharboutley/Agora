import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import ConnectForm from './components/ConnectForm';
import VideoCall from './components/VideoCall';
import './App.css';

function App() {
  const [tokenData, setTokenData] = useState(null);
  const [isInCall, setIsInCall] = useState(false);
  const [userPreferences, setUserPreferences] = useState({
    userName: '',
    preferredLanguage: 'en',
    autoTranslate: false
  });

  const handleJoinCall = (data, preferences) => {
    setTokenData(data);
    setUserPreferences(preferences);
    setIsInCall(true);
  };

  const handleLeaveCall = () => {
    setTokenData(null);
    setIsInCall(false);
  };

  return (
    <Router>
      <div className="App">
        <Routes>
          <Route 
            path="/" 
            element={
              !isInCall ? (
                <ConnectForm onJoinCall={handleJoinCall} />
              ) : (
                <Navigate to="/call" replace />
              )
            } 
          />
          <Route 
            path="/call" 
            element={
              isInCall && tokenData ? (
                <VideoCall 
                  tokenData={tokenData} 
                  userPreferences={userPreferences}
                  onLeaveCall={handleLeaveCall} 
                />
              ) : (
                <Navigate to="/" replace />
              )
            } 
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App;