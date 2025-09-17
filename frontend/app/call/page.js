'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

// Dynamically import VideoCall to avoid SSR issues with Agora SDK
const VideoCall = dynamic(() => import('../../components/VideoCallNext'), {
  ssr: false,
  loading: () => (
    <div className="video-call-container loading">
      <div className="loading-message">
        <h2>Loading video call...</h2>
        <p>Initializing Agora SDK and real-time features</p>
      </div>
    </div>
  )
});

export default function CallPage() {
  const router = useRouter();
  const [tokenData, setTokenData] = useState(null);
  const [userPreferences, setUserPreferences] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Get data from sessionStorage
    if (typeof window !== 'undefined') {
      const storedTokenData = sessionStorage.getItem('tokenData');
      const storedUserPreferences = sessionStorage.getItem('userPreferences');

      if (storedTokenData && storedUserPreferences) {
        setTokenData(JSON.parse(storedTokenData));
        setUserPreferences(JSON.parse(storedUserPreferences));
        setIsLoading(false);
      } else {
        // No call data found, redirect to home
        router.push('/');
      }
    }
  }, [router]);

  const handleLeaveCall = () => {
    // Clear session storage
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('tokenData');
      sessionStorage.removeItem('userPreferences');
    }
    
    // Navigate back to home
    router.push('/');
  };

  if (isLoading) {
    return (
      <div className="video-call-container loading">
        <div className="loading-message">
          <h2>Preparing video call...</h2>
          <p>Setting up your video calling environment</p>
        </div>
      </div>
    );
  }

  if (!tokenData || !userPreferences) {
    return (
      <div className="video-call-container loading">
        <div className="loading-message">
          <h2>No call data found</h2>
          <p>Redirecting to home...</p>
        </div>
      </div>
    );
  }

  return (
    <VideoCall
      tokenData={tokenData}
      userPreferences={userPreferences}
      onLeaveCall={handleLeaveCall}
    />
  );
}