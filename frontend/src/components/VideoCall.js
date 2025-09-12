import React, { useState, useEffect, useRef } from 'react';
import AgoraRTC from 'agora-rtc-sdk-ng';
import {
  AgoraRTCProvider,
  useRTCClient,
  useLocalCameraTrack,
  useLocalMicrophoneTrack,
  usePublish,
  useJoin,
  useRemoteUsers,
  useRemoteAudioTracks,
  LocalVideoTrack,
  RemoteUser
} from 'agora-rtc-react';
import CallControls from './CallControls';
import ChatPanel from './ChatPanel';
import CaptionsOverlay from './CaptionsOverlay';
import io from 'socket.io-client';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

// Create Agora client
const agoraClient = AgoraRTC.createClient({
  mode: 'rtc',
  codec: 'vp8'
});

const VideoCall = ({ tokenData, userPreferences, onLeaveCall }) => {
  return (
    <AgoraRTCProvider client={agoraClient}>
      <VideoCallContent 
        tokenData={tokenData} 
        userPreferences={userPreferences}
        onLeaveCall={onLeaveCall} 
      />
    </AgoraRTCProvider>
  );
};

const VideoCallContent = ({ tokenData, userPreferences, onLeaveCall }) => {
  const client = useRTCClient();
  const { isLoading: isCameraLoading, localCameraTrack } = useLocalCameraTrack(true);
  const { isLoading: isMicLoading, localMicrophoneTrack } = useLocalMicrophoneTrack(true);
  const remoteUsers = useRemoteUsers();
  const { audioTracks } = useRemoteAudioTracks(remoteUsers);

  // Video call states
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenTrack, setScreenTrack] = useState(null);
  
  // Chat and translation states
  const [socket, setSocket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [showCaptions, setShowCaptions] = useState(false);
  const [currentCaption, setCurrentCaption] = useState(null);
  const [isListening, setIsListening] = useState(false);

  // Speech recognition
  const recognitionRef = useRef(null);
  const silenceTimeoutRef = useRef(null);

  // Publish tracks
  const tracksToPublish = [];
  if (localCameraTrack && !isScreenSharing) tracksToPublish.push(localCameraTrack);
  if (localMicrophoneTrack) tracksToPublish.push(localMicrophoneTrack);
  if (screenTrack) tracksToPublish.push(screenTrack);
  
  usePublish(tracksToPublish);

  // Join channel
  useJoin({
    appid: tokenData.appId,
    channel: tokenData.channelName,
    token: tokenData.token,
    uid: parseInt(tokenData.uid)
  });

  // Initialize polling-based chat instead of WebSocket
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
    if ('webkitSpeechRecognition' in window) {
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
          }, 3000); // Stop after 3 seconds of silence
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        if (showCaptions && isListening) {
          // Restart recognition if captions are still enabled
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

  // Play remote audio tracks
  useEffect(() => {
    audioTracks.forEach(track => track.play());
  }, [audioTracks]);

  // Handle video toggle
  const handleVideoToggle = async () => {
    if (localCameraTrack) {
      await localCameraTrack.setEnabled(!isVideoEnabled);
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  // Handle audio toggle
  const handleAudioToggle = async () => {
    if (localMicrophoneTrack) {
      await localMicrophoneTrack.setEnabled(!isAudioEnabled);
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  // Handle screen share
  const handleScreenShare = async () => {
    try {
      if (!isScreenSharing) {
        const screenVideoTrack = await AgoraRTC.createScreenVideoTrack({
          encoderConfig: "1080p_1"
        });
        
        if (localCameraTrack) {
          await client.unpublish(localCameraTrack);
        }
        
        await client.publish(screenVideoTrack);
        setScreenTrack(screenVideoTrack);
        setIsScreenSharing(true);
        
        screenVideoTrack.on('track-ended', () => {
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
      if (screenTrack) {
        await client.unpublish(screenTrack);
        screenTrack.close();
        setScreenTrack(null);
      }
      
      if (localCameraTrack) {
        await client.publish(localCameraTrack);
      }
      
      setIsScreenSharing(false);
    } catch (error) {
      console.error('Error stopping screen share:', error);
    }
  };

  // Handle leave call
  const handleLeaveCall = async () => {
    try {
      if (screenTrack) {
        screenTrack.close();
      }
      
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      
      if (socket) {
        socket.disconnect();
      }
      
      await client.leave();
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

  const deviceLoading = isCameraLoading || isMicLoading;
  
  if (deviceLoading) {
    return (
      <div className="video-call-container loading">
        <div className="loading-message">
          <h2>Initializing video call...</h2>
          <p>Please allow camera and microphone access</p>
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
                  localCameraTrack && (
                    <LocalVideoTrack 
                      track={localCameraTrack} 
                      play={true} 
                      className="video-stream"
                    />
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
                  <RemoteUser user={user} className="video-stream" />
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