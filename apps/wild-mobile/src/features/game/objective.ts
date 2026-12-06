import { HABITAT_ORDER, look } from '@/features/look/tokens'
import type { HabitatId, Progress } from './api'

export type Objective = { title: string; detail: string; habitat: HabitatId | null }

/**
 * The next thing worth doing, from the server's own progression (daily expedition, weekly route, habitats, the
 * existing achievements). Never invents goals the server doesn't track.
 */
export function nextObjective(progress: Progress | null | undefined): Objective {
  if (!progress) return { title: 'Catch a creature', detail: 'Tap one swimming nearby.', habitat: null }
  const daily = progress.daily
  const dailyLeft = Math.max(0, daily.goal - daily.seen.length)
  if (daily.goal > 0 && dailyLeft > 0) {
    return {
      title: `Catch ${dailyLeft} more in ${look.habitats[daily.habitat].label}`,
      detail: `Today's expedition · ${daily.seen.length} of ${daily.goal} found`,
      habitat: daily.habitat,
    }
  }
  const weeklyLeft = Math.max(0, progress.weekly.goal - progress.weekly.seen.length)
  if (progress.weekly.goal > 0 && weeklyLeft > 0) {
    return {
      title: `${weeklyLeft} weekly ${weeklyLeft === 1 ? 'target' : 'targets'} left`,
      detail: `This week's route · ${progress.weekly.seen.length} of ${progress.weekly.goal} found`,
      habitat: null,
    }
  }
  const unexplored = HABITAT_ORDER.find((habitat) => progress.habitats[habitat] === 0)
  if (unexplored) {
    return {
      title: `Find your first creature in ${look.habitats[unexplored].label}`,
      detail: `${look.habitats[unexplored].plain} · towards "Four habitats explored"`,
      habitat: unexplored,
    }
  }
  if (progress.total < 10) {
    return { title: `Catch ${10 - progress.total} more species`, detail: 'Towards "Ten species found"', habitat: null }
  }
  return { title: 'Grow your album', detail: `${progress.total} species so far`, habitat: null }
}
