import '../global.css'

import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { AppProviders } from '@/features/core/data-access/app-providers'
import { GameProvider } from '@/features/game/game-provider'

void SplashScreen.preventAutoHideAsync()

/* eslint-disable @typescript-eslint/no-require-imports */
const fonts = {
  Baloo2_800ExtraBold: require('../../assets/fonts/Baloo2_800ExtraBold.ttf'),
  Baloo2_700Bold: require('../../assets/fonts/Baloo2_700Bold.ttf'),
  Nunito_600SemiBold: require('../../assets/fonts/Nunito_600SemiBold.ttf'),
  Nunito_700Bold: require('../../assets/fonts/Nunito_700Bold.ttf'),
  Nunito_800ExtraBold: require('../../assets/fonts/Nunito_800ExtraBold.ttf'),
  TitanOne_400Regular: require('../../assets/fonts/TitanOne_400Regular.ttf'),
  Rubik_500Medium: require('../../assets/fonts/Rubik_500Medium.ttf'),
  Rubik_700Bold: require('../../assets/fonts/Rubik_700Bold.ttf'),
  Rubik_800ExtraBold: require('../../assets/fonts/Rubik_800ExtraBold.ttf'),
}
/* eslint-enable @typescript-eslint/no-require-imports */

export default function Layout() {
  const [loaded] = useFonts(fonts)
  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync()
  }, [loaded])
  return (
    <AppProviders>
      <GameProvider>
        {loaded ? (
          <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
            <Stack.Screen name="encounter" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="reveal" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="scan" options={{ presentation: 'modal' }} />
            <Stack.Screen name="wallet" options={{ headerShown: false }} />
            <Stack.Screen name="tools" options={{ headerShown: false }} />
            <Stack.Screen name="settings" options={{ headerShown: false }} />
          </Stack>
        ) : null}
      </GameProvider>
    </AppProviders>
  )
}
