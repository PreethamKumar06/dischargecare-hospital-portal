import React, { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { auth2 } from '../doctorauthentication/firebase'; 
import AsyncStorage from '@react-native-async-storage/async-storage';
import Loading from './components/loading'; 

const _layout = () => {
  const segments = useSegments();
  const router = useRouter();
  
  const [isReady, setIsReady] = useState(false); 
  const [currUser, setCurrUser] = useState(null);
  const [sessionExists, setSessionExists] = useState(false);

  // 1. Unified Auth & Session Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth2, async (user) => {
      try {
        const storedSession = await AsyncStorage.getItem('userSession');
        setSessionExists(!!storedSession);
        setCurrUser(user);
      } catch (error) {
        setSessionExists(false);
      } finally {
        // Only set ready once both Firebase and Storage are checked
        setIsReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // 2. Navigation Guard
  useEffect(() => {
    // Stop everything if we aren't ready yet
    if (!isReady) return;

    const checkNavigation = async () => {
      // Re-fetch from disk to ensure no "stale" state during boot
      const storedSession = await AsyncStorage.getItem('userSession');
      const hasValidSession = !!storedSession;
      
      // Determine if the user is currently on an authentication page
      const inAuthGroup = segments[0] === 'login' || segments[0] === 'index' || !segments[0];

      if (currUser && hasValidSession) {
        // If logged in + has session, don't let them stay on login screens
        if (inAuthGroup) {
          router.replace('/dashboard');
        }
      } else {
        // If EITHER Firebase user OR storage is missing, force login
        if (!inAuthGroup) {
          router.replace('/login');
        }
      }
    };

    checkNavigation();
  }, [currUser, segments, isReady]);

  // Show your loading component while checking credentials
  if (!isReady) return <Loading />; 

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="dashboard" />
      <Stack.Screen name="(doctor)" />
      <Stack.Screen name="(patient)" />
      <Stack.Screen name="(others)" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default _layout;