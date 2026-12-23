import { createRouter, createWebHistory } from 'vue-router'

import HomeView from '../pages/home/HomeView.vue'
import { useRoomSession } from '@/stores/roomSession'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (!savedPosition && to.name === 'explore' && from.name === 'explore') {
      // Explore owns its scroll position in the results panel, not the document.
      return false
    }
    return savedPosition ?? { top: 0 }
  },
  routes: [
    {
      path: '/account',
      meta: { title: '내 계정' },
      component: () => import('../pages/account/AccountView.vue'),
    },
    {
      path: '/',
      name: 'home',
      meta: { title: 'HARU 여행 플래너' },
      component: () => import('../pages/home/TravelHomeView.vue'),
    },
    {
      path: '/explore',
      name: 'explore',
      meta: { title: '여행지 탐색' },
      component: () => import('../pages/explore/ExploreView.vue'),
    },
    {
      path: '/planner',
      alias: '/recommend',
      name: 'planner',
      meta: { title: '일정 추천' },
      component: () => import('../pages/planner/PlannerView.vue'),
    },
    {
      path: '/chat',
      name: 'travel-chat',
      meta: { title: 'AI 여행 도우미', requiresLogin: true },
      component: () => import('../pages/chat/TravelChatView.vue'),
    },
    {
      path: '/vote',
      name: 'vote',
      meta: { title: '모임 투표', requiresLogin: true },
      component: () => import('../pages/trip/VoteView.vue'),
    },
    {
      path: '/qna',
      name: 'qna',
      meta: { title: '여행 커뮤니티' },
      component: () => import('../pages/community/CommunityList.vue'),
    },
    {
      path: '/qna/new',
      name: 'qna-new',
      meta: { title: '글 쓰기', requiresLogin: true },
      component: () => import('../pages/community/CommunityPostForm.vue'),
    },
    {
      path: '/qna/:id',
      name: 'qna-detail',
      meta: { title: '여행 커뮤니티' },
      component: () => import('../pages/community/CommunityDetail.vue'),
    },
    {
      path: '/qna/:id/edit',
      name: 'qna-edit',
      meta: { title: '글 수정', requiresLogin: true },
      component: () => import('../pages/community/CommunityPostForm.vue'),
    },
    {
      path: '/login',
      meta: { title: '로그인', guest: true, day1: true },
      redirect: (to) => ({ path: '/account', query: { ...to.query, mode: '로그인' } }),
    },
    {
      path: '/register',
      meta: { title: '회원가입', guest: true, day1: true },
      redirect: (to) => ({ path: '/account', query: { ...to.query, mode: '회원가입' } }),
    },
    {
      path: '/forgot-password',
      meta: { title: '비밀번호 찾기', day1: true },
      redirect: (to) => ({ path: '/account', query: { ...to.query, mode: '비밀번호 찾기' } }),
    },
    {
      path: '/reset-password',
      meta: { title: '비밀번호 재설정', day1: true },
      redirect: (to) => ({ path: '/account', query: { ...to.query, mode: '비밀번호 찾기' } }),
    },
    {
      path: '/mypage',
      meta: { title: '마이페이지', auth: true, day1: true },
      redirect: (to) => ({ path: '/account', query: { ...to.query, mode: '로그인' } }),
    },
    {
      path: '/my-trips',
      name: 'my-trips',
      meta: { title: '내 여행', auth: true, day1: true },
      component: () => import('../pages/personal/MyTrips.vue'),
    },
    {
      path: '/my-trips/:id',
      name: 'my-trip-detail',
      meta: { title: '내 여행 상세', auth: true, day1: true },
      component: () => import('../pages/personal/MyTripDetail.vue'),
    },
    {
      path: '/trips',
      meta: { title: '내 여행방', auth: true, day1: true },
      component: () => import('../pages/trip/TripsView.vue'),
    },
    {
      path: '/trips/new',
      meta: { title: '여행방 만들기', auth: true, day1: true },
      component: () => import('../pages/trip/TripCreateView.vue'),
    },
    {
      path: '/trips/join',
      meta: { title: '여행방 참여', auth: true, day1: true },
      component: () => import('../pages/trip/TripJoinView.vue'),
    },
    {
      path: '/trips/:tripId',
      name: 'trip-detail',
      meta: { title: '여행방', auth: true, day1: true },
      component: () => import('../pages/trip/TripDetailView.vue'),
    },
    {
      path: '/propose',
      meta: { title: '장소 제안', auth: true, day1: true },
      component: () => import('../pages/trip/ProposeView.vue'),
    },
    { path: '/palette', meta: { title: '컬러 팔레트' }, component: HomeView },
    {
      path: '/about',
      name: 'about',
      meta: { title: '소개' },
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../pages/common/AboutView.vue'),
    },
    ...[
      ['login-required', '로그인이 필요합니다'],
      ['forbidden', '접근 권한이 없습니다'],
      ['unavailable', '서버에 연결할 수 없습니다'],
    ].map(([name, title]) => ({
      path: '/' + name,
      name,
      meta: { title },
      component: () => import('../pages/common/NotFoundView.vue'),
    })),
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      meta: { title: '페이지를 찾을 수 없습니다' },
      component: () => import('../pages/common/NotFoundView.vue'),
    },
  ],
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresLogin && !to.meta.auth) return
  try {
    if (!(await useRoomSession().restore()))
      return { path: '/account', query: { next: to.fullPath } }
  } catch (e) {
    if (e.status === 401) return { path: '/account', query: { next: to.fullPath } }
    return {
      name: e.status === 403 ? 'forbidden' : 'unavailable',
      query: { next: to.fullPath },
    }
  }
})
window.addEventListener('travel-access-error', ({ detail }) => {
  const current = router.currentRoute.value
  router.push({
    name: detail === 401 ? 'login-required' : 'forbidden',
    query: { next: current.fullPath },
  })
})

router.afterEach((to, from, failure) => {
  if (!failure) document.title = to.meta.title ? `${to.meta.title} · HARU` : 'HARU 여행 플래너'
})

export default router
