import { defineStore } from 'pinia'
import { ref } from 'vue'
import { travelApi } from '../services/travelApi.js'

// The account screen and protected room routes share the Spring HTTP session.
export const useRoomSession = defineStore('roomSession', () => {
  const member = ref(null)
  let revision = 0
  function setMember(value) {
    revision++
    member.value = value
  }
  async function restore() {
    const current = ++revision
    try {
      const data = await travelApi.request('/members/me?optional=true')
      if (current === revision) member.value = data
      return data
    } catch (error) {
      if (current === revision && error.status === 401) member.value = null
      throw error
    }
  }
  async function logout() {
    await travelApi.request('/session', 'DELETE')
    setMember(null)
  }
  return { member, setMember, restore, logout }
})
