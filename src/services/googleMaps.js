import { ref } from 'vue'

export const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim()
export const mapsAuthFailed = ref(false)
let pending

export function loadGoogleMaps() {
  if (pending) return pending
  pending = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const params = new URLSearchParams({
      key: mapsKey,
      callback: 'haruMapsReady',
      loading: 'async',
      libraries: 'marker',
      language: 'ko',
      region: 'KR',
      v: 'weekly',
    })
    window.haruMapsReady = () => {
      delete window.haruMapsReady
      resolve(window.google.maps)
    }
    window.gm_authFailure = () => {
      mapsAuthFailed.value = true
    }
    script.onerror = () => {
      script.remove()
      delete window.haruMapsReady
      pending = undefined
      reject(new Error('Google Maps SDK 로드 실패'))
    }
    script.async = true
    script.src = 'https://maps.googleapis.com/maps/api/js?' + params
    document.head.append(script)
  })
  return pending
}
