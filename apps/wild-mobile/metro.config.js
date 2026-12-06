const { getDefaultConfig } = require('expo/metro-config')
const { withUniwindConfig } = require('uniwind/metro') // make sure this import exists
const path = require('path')

const projectRoot = __dirname
const sharedRoot = path.resolve(projectRoot, '../../packages/shared')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot)

// Monorepo: this app keeps its own node_modules (Expo SDK 58) apart from the root workspace
// (apps/mobile runs SDK 57). Watch the shared package and prefer this app's node_modules;
// hierarchical lookup stays on because packages nest their own dependencies (e.g. reanimated's semver).
config.watchFolders = [sharedRoot]
config.resolver.nodeModulesPaths = [path.join(projectRoot, 'node_modules')]
config.resolver.extraNodeModules = { '@spore/shared': sharedRoot }
config.resolver.unstable_enableSymlinks = true

// Apply uniwind modifications before exporting
const uniwindConfig = withUniwindConfig(config, {
  // relative path to your global.css file
  cssEntryFile: './src/global.css',
  // optional: path to typings
  dtsFile: './src/uniwind-types.d.ts',
})

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
uniwindConfig.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

module.exports = uniwindConfig
