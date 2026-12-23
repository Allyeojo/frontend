// Only return to a known application screen after authentication.
export function returnPath(router, value) {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || value.includes('\\')) return '/'
  const target = router.resolve(value)
  if (target.meta.auth) return target.fullPath
  return [
    'home',
    'vote',
    'planner',
    'explore',
    'qna',
    'qna-new',
    'qna-detail',
    'qna-edit',
  ].includes(target.name)
    ? target.fullPath
    : '/'
}
