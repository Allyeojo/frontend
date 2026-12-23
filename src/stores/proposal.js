import { defineStore } from 'pinia'
import { ref } from 'vue'
export const useProposalStore = defineStore('proposal', () => {
  const place = ref(null)
  try {
    place.value = JSON.parse(sessionStorage.getItem('haru.proposal') || 'null')
  } catch {
    /* Optional draft. */
  }
  function select(value) {
    place.value = value
    try {
      sessionStorage.setItem('haru.proposal', JSON.stringify(value))
    } catch {
      /* Keep in memory. */
    }
  }
  function clear() {
    place.value = null
    try {
      sessionStorage.removeItem('haru.proposal')
    } catch {
      /* Optional storage. */
    }
  }
  return { place, select, clear }
})
