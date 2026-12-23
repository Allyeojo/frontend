// Keep the adoption chat rail breakpoint aligned with TripDetailView.vue.
export const ADOPTION_CHAT_RAIL_MIN_WIDTH = 900

export function shouldOpenRoomChat(step, supportsCollaboration, viewportWidth) {
  if (!supportsCollaboration) return false
  if (step === 1) return viewportWidth >= ADOPTION_CHAT_RAIL_MIN_WIDTH
  if (step === 2) return viewportWidth >= 1050
  return false
}
