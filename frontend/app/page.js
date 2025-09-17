'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ConnectForm from '../components/ConnectForm';

export default function HomePage() {
  const router = useRouter();
  const [isConnecting, setIsConnecting] = useState(false);

  const handleJoinCall = (tokenData, userPreferences) => {
    setIsConnecting(true);
    
    // Store data in sessionStorage for the call page
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('tokenData', JSON.stringify(tokenData));
      sessionStorage.setItem('userPreferences', JSON.stringify(userPreferences));
      
      // Navigate to call page
      router.push('/call');
    }
  };

  return (
    <ConnectForm 
      onJoinCall={handleJoinCall} 
      isConnecting={isConnecting}
    />
  );
}