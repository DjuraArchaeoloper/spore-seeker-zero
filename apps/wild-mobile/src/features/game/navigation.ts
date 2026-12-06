import { router } from 'expo-router'

/**
 * Lands on a tab screen with the tab bar, from anywhere on the root stack (an encounter, the scanner, the save
 * sheet): pop back to the root screen, then replace it with the tab route. (`dismissTo` drops the nested tab when the
 * target navigator is not in the history yet, and lands on the first tab instead.)
 */
export function showTab(href: '/reveal' | '/collect' | '/catch') {
  if (router.canDismiss()) router.dismissAll()
  router.replace(href)
}
