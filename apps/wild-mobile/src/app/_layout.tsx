import '../global.css'

import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { AppProviders } from '@/features/core/data-access/app-providers'
import { GameProvider } from '@/features/game/game-provider'

void SplashScreen.preventAutoHideAsync()

const fonts = {
  Baloo2_800ExtraBold: require('../../assets/fonts/Baloo2_800ExtraBold.ttf'),
  Baloo2_700Bold: require('../../assets/fonts/Baloo2_700Bold.ttf'),
  Nunito_600SemiBold: require('../../assets/fonts/Nunito_600SemiBold.ttf'),
  Nunito_700Bold: require('../../assets/fonts/Nunito_700Bold.ttf'),
  Nunito_800ExtraBold: require('../../assets/fonts/Nunito_800ExtraBold.ttf'),
}

export default function Layout() {
  const [loaded, failed] = useFonts(fonts)
  useEffect(() => {
    if (loaded || failed) void SplashScreen.hideAsync()
  }, [loaded, failed])
  return (
    <AppProviders>
      <GameProvider>
        {loaded || failed ? (
          <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
            <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
            <Stack.Screen name="encounter" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="species/[mint]" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="save" options={{ presentation: 'transparentModal', animation: 'fade' }} />
            <Stack.Screen name="wallet" options={{ headerShown: false }} />
            <Stack.Screen name="tools" options={{ headerShown: false }} />
            <Stack.Screen name="settings" options={{ headerShown: false }} />
          </Stack>
        ) : null}
      </GameProvider>
    </AppProviders>
  )
}
