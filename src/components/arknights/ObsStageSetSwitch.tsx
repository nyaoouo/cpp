import { SegmentedControl } from '@blueprintjs/core'
import { useAtom, useAtomValue } from 'jotai'
import { memo } from 'react'
import { useCpp } from '../../Cpp'
import {
  OBS_STAGE_SET_KEY,
  ObsStageSet,
  obsForbiddenStageIds,
  obsStageSetOf,
  obsStagesAtom,
  obsStagesOf,
  useObsStagesLoader,
} from '../../obs'
import { gt } from '../../pkg/gt'

/** Why 「只看我能打的」 cannot be chosen, or null when it can */
function useUnavailableHint(): string | null {
  const state = useAtomValue(obsStagesAtom)
  if (obsForbiddenStageIds([], 'player', obsStagesOf(state)).available) return null
  if (state.phase === 'noToken') return gt.gettext('请从网页后台或游戏内打开，才能只看你能打的关卡')
  if (state.phase === 'failed')
    return gt
      .gettext('读取你能打的关卡失败：%s，现在按服务器开放的关卡规划') /* I10N: %s: the reason */
      .replaceAll('%s', state.message)
  if (state.phase === 'ready') return gt.gettext('服务器没有返回你能打的关卡，现在按服务器开放的关卡规划')
  return gt.gettext('正在读取你能打的关卡…')
}

/** 「只看我能打的 / 服务器开放的」: which stage set the farm planner may use; obs mode only */
// PURE: keeps the component, and the obs URLs it reaches, out of the default build
export const ObsStageSetSwitch = /* @__PURE__ */ memo(({ fill, hint }: { fill?: boolean; hint?: 'wide' | 'body' }) => {
  const cpp = useCpp()
  useObsStagesLoader(cpp.store, cpp.storagePrefix)
  const [game, setGame] = useAtom(cpp.preferenceAtoms.gameAtom)
  const unavailable = useUnavailableHint()
  const value: ObsStageSet = unavailable == null ? obsStageSetOf(game) : 'server'
  return (
    <>
      <span title={unavailable ?? undefined} style={fill ? { display: 'flex' } : undefined}>
        <SegmentedControl
          intent="primary"
          size="small"
          fill={fill}
          value={value}
          onValueChange={(x) => setGame((g) => ({ ...g, [OBS_STAGE_SET_KEY]: x }))}
          options={[
            { label: gt.pgettext('stage panel', '只看我能打的'), value: 'player', disabled: unavailable != null },
            { label: gt.pgettext('stage panel', '服务器开放的'), value: 'server' },
          ]}
        />
      </span>
      {hint && unavailable != null ? (
        hint === 'wide' ? (
          <span className="cpp-stages-muted cpp-stages-wide-hint" title={unavailable}>
            {unavailable}
          </span>
        ) : (
          <span className="cpp-stages-muted" style={{ fontSize: 12 }}>
            {unavailable}
          </span>
        )
      ) : null}
    </>
  )
})
