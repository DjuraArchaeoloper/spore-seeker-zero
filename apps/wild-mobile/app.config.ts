import type { ConfigContext, ExpoConfig } from 'expo/config'

// Dev and preview builds install as com.spor.wild.dev so they sit beside the release build
// (com.spor.wild) and never collide with the published SPØR app (com.spor.seekerzero*).
export default ({ config }: ConfigContext): ExpoConfig => {
  const release = process.env.EXPO_PUBLIC_WILD_ENV === 'release'

  return {
    ...config,
    name: release ? 'SPØR WILD' : 'SPØR WILD Dev',
    slug: config.slug ?? 'spor-wild',
    android: {
      ...config.android,
      package: release ? 'com.spor.wild' : 'com.spor.wild.dev',
      // Only what the game uses: camera (Scan) and network. Storage and biometric permissions pulled in by
      // libraries are blocked; the dApp Store rejected the SPØR v7 build for excess permissions (PER-001).
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ],
    },
    plugins: [
      ...(config.plugins ?? []),
      // Internal devnet builds may talk to a WILD server on the developer's machine (adb reverse, http://localhost).
      // Release builds keep Android's default: HTTPS only.
      ['expo-build-properties', { android: { usesCleartextTraffic: !release } }],
    ],
    extra: {
      ...config.extra,
      wildEnv: release ? 'release' : 'devnet',
    },
  }
}
