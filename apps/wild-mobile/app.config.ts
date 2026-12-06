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
    },
    extra: {
      ...config.extra,
      wildEnv: release ? 'release' : 'devnet',
    },
  }
}
