import { MenuItem } from '@blueprintjs/core'
import { memo } from 'react'
import useEvent from 'react-use-event-hook'
import { useCpp, useGameAdapter } from '../../Cpp'
import { getObsToken, obsPlayerUrl, refreshObsStages } from '../../obs'
import { Arknights, ArknightsAdapter } from '../../pkg/cpp-arknights'
import { toSklandInput } from '../../pkg/cpp-arknights/skland'
import { gt } from '../../pkg/gt'
import { AppToaster } from '../Toaster'
import { useSklandImport } from './importHooks'

function notice(message: string) {
  void AppToaster.then((t) => t.show({ icon: 'error', intent: 'danger', message }))
}

/** 「从 OBS 同步」: pulls the token's player from the OBS server in Skland format and imports it like 「导入森空岛数据」 */
// PURE: keeps the component, and the obs URLs it reaches, out of the default build
export const ObsSyncMenuItem = /* @__PURE__ */ memo(() => {
  const cpp = useCpp()
  const ga = useGameAdapter<Arknights>() as ArknightsAdapter
  const importSkland = useSklandImport()
  const token = getObsToken(cpp.storagePrefix)
  const hint = gt.gettext('请从网页后台或游戏内打开以同步')

  const sync = useEvent(async () => {
    if (!token) return
    try {
      await ga.getDataManager().update({ absolutelyRequiredOnly: true })
    } catch (e) {
      console.error(e)
    }
    try {
      const res = await fetch(obsPlayerUrl(token))
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        notice(typeof body?.detail === 'string' ? body.detail : `${res.status} ${res.statusText}`)
        return
      }
      const body = await res.json()
      await importSkland(toSklandInput(body.skland))
      // The save changed, so may the stages it can play
      void refreshObsStages(cpp.store, cpp.storagePrefix)
    } catch (e) {
      console.error(e)
      notice(e instanceof Error ? e.message : String(e))
    }
  })

  return (
    <MenuItem
      icon={'refresh'}
      multiline={true}
      disabled={!token}
      title={token ? undefined : hint}
      text={
        token ? (
          gt.gettext('从 OBS 同步')
        ) : (
          <>
            {gt.gettext('从 OBS 同步')}
            <div className="cpp-menu-secondary">{hint}</div>
          </>
        )
      }
      onClick={() => void sync()}
    />
  )
})
