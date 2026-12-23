<script setup>
defineProps({ pose: { type: Number, required: true } })
</script>

<template>
  <div class="trip-characters" aria-hidden="true">
    <svg
      viewBox="0 0 220 208"
      fill="none"
      stroke="currentColor"
      stroke-width="3.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
      class="traveler"
    >
      <defs>
        <g id="trip-bird">
          <!-- Feather tuft, round head and travelling scarf -->
          <path
            d="M55 53C21 62 12 107 40 124Q71 140 110 123C139 107 128 55 86 52
            C98 31 80 29 73 50C63 24 44 34 55 53Z"
          />
          <path d="M36 121Q72 142 111 122L108 134Q69 152 37 132Z" />
          <path d="M40 133Q23 131 9 146L23 147L21 156Q35 152 47 136" />
          <path d="M57 85v6m43-6v6" stroke-width="5" />
          <path d="M71 96Q78 91 86 96Q79 108 71 96ZM41 101l-3 5m10-5-3 5m63-5-3 5m10-5-3 5" />
          <path d="M49 138Q17 182 77 183Q127 181 102 137" />
        </g>
        <g id="trip-stars">
          <path d="M0-12Q0 0 10 0Q0 0 0 12Q0 0-10 0Q0 0 0-12Z" />
        </g>
      </defs>
      <g class="pose" :class="{ active: pose === 0 }">
        <use href="#trip-bird" />
        <path d="M43 145Q20 174 49 160L61 148M105 141Q125 155 133 133Q139 118 124 125L108 131" />
        <path d="M59 182l-5 12H40m49-11 15 9 9-7" />
        <g transform="rotate(-12 166 148)">
          <path d="M153 116V88h20v28M149 88h28" />
          <rect x="132" y="116" width="63" height="69" rx="11" />
          <path d="M145 129v42m36-42v42m-22-9v10" />
          <rect x="153" y="134" width="20" height="15" rx="3" transform="rotate(16 163 141)" />
          <circle cx="146" cy="190" r="4" />
          <circle cx="183" cy="190" r="4" />
        </g>
        <use href="#trip-stars" x="157" y="38" />
        <path d="M11 183h19m-10-9h13" />
      </g>
      <g class="pose" :class="{ active: pose === 1 }">
        <use href="#trip-bird" transform="translate(0 -4) rotate(7 69 107)" />
        <path
          d="M44 140Q65 132 71 158Q57 167 45 153M109 139Q126 143 139 122Q148 110 135 106L119 119"
        />
        <path d="M61 180v12H48m42-12v12h13" />
        <path d="M168 131C158 114 133 94 133 68a35 35 0 0 1 70 0c0 26-25 46-35 63Z" />
        <circle cx="168" cy="68" r="13" />
        <path d="M117 187C182 199 223 164 174 155S145 141 163 140" stroke-dasharray="4 8" />
        <use href="#trip-stars" x="22" y="50" />
      </g>
      <g class="pose" :class="{ active: pose === 2 }">
        <use href="#trip-bird" transform="translate(0 6) rotate(-12 69 107)" />
        <path d="M49 146Q26 120 20 136Q19 148 42 161M113 128Q114 98 132 99Q144 108 117 142" />
        <path d="M72 191l-6 10-11-4m48-12 18-8-2-10" />
        <g transform="translate(111 18) rotate(-20 53 34)">
          <path d="M4 20L98 8L40 74L31 43Z M31 43L98 8L39 54L40 74 M39 54L70 63L98 8" />
        </g>
        <path d="M125 78l-8 10m-4-18-10 9m58 26Q160 142 193 149" stroke-dasharray="4 7" />
        <use href="#trip-stars" x="180" y="174" />
      </g>
    </svg>
    <svg
      class="peek"
      viewBox="0 0 190 186"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
    >
      <use href="#trip-bird" transform="translate(26 -8) rotate(-25 76 126) scale(1.18)" />
      <path d="M95 167C73 183 15 140 34 114C42 103 54 122 58 131" />
      <path d="M16 102l-8-6m19-6-5-11m19 8 3-10" />
      <use href="#trip-stars" x="37" y="38" />
    </svg>
  </div>
</template>

<style scoped>
.trip-characters {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
  color: var(--color-primary);
  opacity: 0.15;
}
svg {
  position: absolute;
  width: clamp(102px, calc((100vw - var(--page-width)) / 2 - 8px), 224px);
}
.traveler {
  left: 4px;
  bottom: 4vh;
}
.peek {
  right: 0;
  bottom: 0;
  transform: translate(21%, 20%);
}
.pose {
  opacity: 0;
  transform: translateY(4px);
}
.pose.active {
  opacity: 1;
  transform: translateY(0);
}
@media (prefers-reduced-motion: no-preference) {
  .pose {
    transition:
      opacity 0.4s ease,
      transform 0.4s ease;
  }
}
@media (max-width: 960px) {
  .peek {
    display: none;
  }
  .traveler {
    width: 80px;
    left: -8px;
    bottom: 12px;
  }
}
</style>
