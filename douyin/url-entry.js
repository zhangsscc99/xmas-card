// 开发期直达详情页入口解析：
// 仅在 URL 明确带 ?scene=detail 或 #detail（且非宿主显式切页事件）时直达 detail；
// 不带参数时行为与抖音容器内完全一致。

export function resolveSceneForLifecycle(state, locationLike) {
  const hostScene = state && state.scene ? state.scene : null;
  if (state && state.type === 'scene' && hostScene) {
    return hostScene;
  }
  if (hostScene === 'detail') {
    return 'detail';
  }
  const loc = locationLike !== undefined ? locationLike : (typeof window !== 'undefined' ? window.location : null);
  if (loc) {
    const search = typeof loc.search === 'string' ? loc.search : '';
    const hash = typeof loc.hash === 'string' ? loc.hash : '';
    if (/[?&]scene=detail(?:&|$)/.test(search)) {
      return 'detail';
    }
    if (hash === '#detail' || hash === '#/detail') {
      return 'detail';
    }
  }
  return hostScene || 'feed';
}
