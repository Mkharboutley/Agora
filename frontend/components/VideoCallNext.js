'use client';

import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import CallControls from './CallControls';
import ChatPanel from './ChatPanel';
import CaptionsOverlay from './CaptionsOverlay';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

const VideoCall = ({ tokenData, userPreferences, onLeaveCall }) => {
  // Video call states
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState([]);
  
  // Chat and translation states
  const [messages, setMessages] = useState([]);
  const [showCaptions, setShowCaptions] = useState(false);
  const [currentCaption, setCurrentCaption] = useState(null);
  const [isListening, setIsListening] = useState(false);

  // Agora client and tracks
  const [agoraClient, setAgoraClient] = useState(null);
  const [localVideoTrack, setLocalVideoTrack] = useState(null);
  const [localAudioTrack, setLocalAudioTrack] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // Speech recognition
  const recognitionRef = useRef(null);
  const silenceTimeoutRef = useRef(null);

  // Initialize Agora SDK
  useEffect(() => {
    const initializeAgora = async () => {
      try {
        // Dynamic import to avoid SSR issues
        const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
        
        const client = AgoraRTC.createClient({
          mode: 'rtc',
          codec: 'vp8'
        });

        // Create local tracks
        const [videoTrack, audioTrack] = await AgoraRTC.createMicrophoneAndCameraTracks();
        
        setAgoraClient(client);
        setLocalVideoTrack(videoTrack);
        setLocalAudioTrack(audioTrack);

        // Join channel
        await client.join(
          tokenData.appId,
          tokenData.channelName,
          tokenData.token,
          parseInt(tokenData.uid)
        );

        // Publish tracks
        await client.publish([videoTrack, audioTrack]);

        // Handle remote users
        client.on('user-published', async (user, mediaType) => {
          await client.subscribe(user, mediaType);
          console.log('User published:', user.uid, mediaType);
          
          if (mediaType === 'video') {
            setRemoteUsers(prev => {
              const existing = prev.find(u => u.uid === user.uid);
              if (existing) {
                return prev.map(u => u.uid === user.uid ? user : u);
              }
              return [...prev, user];
            });
          }
          
          if (mediaType === 'audio') {
            user.audioTrack.play();
          }
        });

        client.on('user-unpublished', (user) => {
          console.log('User unpublished:', user.uid);
          setRemoteUsers(prev => prev.filter(u => u.uid !== user.uid));
        });

        client.on('user-left', (user) => {
          console.log('User left:', user.uid);
          setRemoteUsers(prev => prev.filter(u => u.uid !== user.uid));
        });

        setIsInitialized(true);
        console.log('Agora SDK initialized successfully');

      } catch (error) {
        console.error('Failed to initialize Agora SDK:', error);
        setIsInitialized(true); // Still show interface for demo
      }
    };

    initializeAgora();

    return () => {
      // Cleanup
      if (agoraClient) {
        agoraClient.leave();
      }
      if (localVideoTrack) {
        localVideoTrack.close();
      }
      if (localAudioTrack) {
        localAudioTrack.close();
      }
    };
  }, [tokenData]);

  // Initialize polling-based chat
  useEffect(() => {
    let pollInterval;
    
    const initializeChat = async () => {
      console.log('Initializing polling-based chat for channel:', tokenData.channelName);
      
      // Load existing messages
      try {
        const response = await axios.get(`${BACKEND_URL}/api/channels/${tokenData.channelName}/messages`);
        setMessages(response.data);
        console.log('Loaded existing messages:', response.data.length);
      } catch (error) {
        console.error('Failed to load messages:', error);
      }
      
      // Start polling for new messages every 2 seconds
      pollInterval = setInterval(async () => {
        try {
          const response = await axios.get(`${BACKEND_URL}/api/channels/${tokenData.channelName}/messages`);
          const newMessages = response.data;
          
          setMessages(prevMessages => {
            // Only update if we have new messages
            if (newMessages.length !== prevMessages.length) {
              console.log('New messages received:', newMessages.length - prevMessages.length);
              return newMessages;
            }
            return prevMessages;
          });
        } catch (error) {
          console.error('Failed to poll messages:', error);
        }
      }, 2000);
    };
    
    initializeChat();
    
    return () => {
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [tokenData.channelName]);

  // Initialize speech recognition for live captions
  useEffect(() => {
    if (typeof window !== 'undefined' && 'webkitSpeechRecognition' in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = userPreferences.preferredLanguage || 'en-US';

      recognition.onresult = async (event) => {
        const lastResult = event.results[event.results.length - 1];
        
        if (lastResult.isFinal) {
          const transcript = lastResult[0].transcript.trim();
          
          if (transcript && showCaptions) {
            // Translate and display caption
            try {
              const response = await axios.post(`${BACKEND_URL}/api/translate`, {
                text: transcript,
                targetLanguage: userPreferences.preferredLanguage,
                sourceLanguage: 'en'
              });

              const captionData = {
                originalText: transcript,
                translatedText: response.data.translatedText,
                language: userPreferences.preferredLanguage,
                userId: tokenData.uid,
                timestamp: new Date().toISOString()
              };

              setCurrentCaption(captionData);
              
              // Clear after 4 seconds
              setTimeout(() => setCurrentCaption(null), 4000);
            } catch (error) {
              console.error('Caption translation error:', error);
            }
          }

          // Reset silence timeout
          if (silenceTimeoutRef.current) {
            clearTimeout(silenceTimeoutRef.current);
          }
          
          silenceTimeoutRef.current = setTimeout(() => {
            if (isListening) {
              recognition.stop();
              setIsListening(false);
            }
          }, 3000);
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        if (showCaptions && isListening) {
          setTimeout(() => recognition.start(), 100);
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
    };
  }, [showCaptions, userPreferences.preferredLanguage, tokenData.uid, isListening]);

  // Handle captions toggle
  const handleCaptionsToggle = () => {
    const newShowCaptions = !showCaptions;
    setShowCaptions(newShowCaptions);

    if (newShowCaptions && recognitionRef.current) {
      recognitionRef.current.start();
      setIsListening(true);
    } else if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  };

  // Handle video toggle
  const handleVideoToggle = async () => {
    if (localVideoTrack) {
      await localVideoTrack.setEnabled(!isVideoEnabled);
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  // Handle audio toggle
  const handleAudioToggle = async () => {
    if (localAudioTrack) {
      await localAudioTrack.setEnabled(!isAudioEnabled);
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  // Handle screen share
  const handleScreenShare = async () => {
    try {
      if (!isScreenSharing && agoraClient) {
        const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
        const screenTrack = await AgoraRTC.createScreenVideoTrack({
          encoderConfig: "1080p_1"
        });
        
        if (localVideoTrack) {
          await agoraClient.unpublish(localVideoTrack);
        }
        
        await agoraClient.publish(screenTrack);
        setIsScreenSharing(true);
        
        screenTrack.on('track-ended', () => {
          handleStopScreenShare();
        });
        
      } else {
        await handleStopScreenShare();
      }
    } catch (error) {
      console.error('Screen sharing error:', error);
      alert('Failed to start screen sharing. Please try again.');
    }
  };

  const handleStopScreenShare = async () => {
    try {
      if (agoraClient && localVideoTrack) {
        await agoraClient.publish(localVideoTrack);
      }
      setIsScreenSharing(false);
    } catch (error) {
      console.error('Error stopping screen share:', error);
    }
  };

  // Handle leave call
  const handleLeaveCall = async () => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      
      if (agoraClient) {
        await agoraClient.leave();
      }
      
      if (localVideoTrack) {
        localVideoTrack.close();
      }
      
      if (localAudioTrack) {
        localAudioTrack.close();
      }
      
      onLeaveCall();
    } catch (error) {
      console.error('Error leaving call:', error);
      onLeaveCall();
    }
  };

  // Send chat message using REST API
  const handleSendMessage = async (message) => {
    if (message.trim()) {
      try {
        const messageData = {
          channelName: tokenData.channelName,
          userId: tokenData.uid,
          userName: userPreferences.userName,
          message: message.trim(),
          language: userPreferences.preferredLanguage,
          autoTranslate: userPreferences.autoTranslate,
          targetLanguage: userPreferences.preferredLanguage,
          messageType: 'text'
        };

        const response = await axios.post(`${BACKEND_URL}/api/channels/${tokenData.channelName}/messages`, messageData);
        console.log('Message sent successfully:', response.data);
        
        // Immediately update messages to show the new message
        setMessages(prev => [...prev, response.data]);
        
      } catch (error) {
        console.error('Failed to send message:', error);
      }
    }
  };

  if (!isInitialized) {
    return (
      <div className="video-call-container loading">
        <div className="loading-message">
          <h2>Initializing video call...</h2>
          <p>Setting up Agora SDK and real-time features...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="video-call-container">
      <div className="video-call-header">
        <h2>Channel: {tokenData.channelName}</h2>
        <div className="participant-count">
          👥 {remoteUsers.length + 1}/3 participants
          {showCaptions && <span style={{marginLeft: '1rem', color: '#667eea'}}>🎤 Live Captions</span>}
        </div>
      </div>

      <div className="video-call-main">
        <div className="video-section">
          <div className={`video-grid ${remoteUsers.length === 0 ? 'single' : remoteUsers.length === 1 ? 'dual' : 'triple'}`}>
            {/* Local video */}
            <div className="video-container local">
              <div className="video-wrapper">
                {isScreenSharing ? (
                  <div className="screen-share-indicator">
                    📺 Sharing Screen
                  </div>
                ) : (
                  localVideoTrack ? (
                    <div 
                      ref={(ref) => {
                        if (ref && localVideoTrack) {
                          localVideoTrack.play(ref);
                        }
                      }}
                      className="video-stream"
                      style={{ width: '100%', height: '100%' }}
                    />
                  ) : (
                    <div className="screen-share-indicator">
                      📹 Camera Loading...
                    </div>
                  )
                )}
              </div>
              <div className="video-label">
                {userPreferences.userName} (You) {!isVideoEnabled && '(Camera Off)'}
              </div>
            </div>

            {/* Remote users */}
            {remoteUsers.slice(0, 2).map((user) => (
              <div key={user.uid} className="video-container remote">
                <div className="video-wrapper">
                  <div 
                    ref={(ref) => {
                      if (ref && user.videoTrack) {
                        user.videoTrack.play(ref);
                      }
                    }}
                    className="video-stream"
                    style={{ width: '100%', height: '100%' }}
                  />
                </div>
                <div className="video-label">
                  User {user.uid}
                </div>
              </div>
            ))}
          </div>
        </div>

        <ChatPanel 
          messages={messages}
          onSendMessage={handleSendMessage}
          userPreferences={userPreferences}
          currentUserId={tokenData.uid}
        />
      </div>

      <CallControls
        isVideoEnabled={isVideoEnabled}
        isAudioEnabled={isAudioEnabled}
        isScreenSharing={isScreenSharing}
        showCaptions={showCaptions}
        onVideoToggle={handleVideoToggle}
        onAudioToggle={handleAudioToggle}
        onScreenShare={handleScreenShare}
        onCaptionsToggle={handleCaptionsToggle}
        onLeaveCall={handleLeaveCall}
      />

      {currentCaption && (
        <CaptionsOverlay caption={currentCaption} />
      )}
    </div>
  );
};

export default VideoCall;