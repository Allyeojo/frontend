<template>
  <svg viewBox="0 0 160 78" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    <g v-if="region === 'busan'">
      <circle cx="116" cy="26" r="13" fill="#ffbe73" />
      <path d="M0 42 Q22 13 47 31 T98 42L160 38V78H0" fill="#86d6d4" />
      <path d="M0 42H160V78H0" fill="#61bde5" />
      <path d="M0 54 Q20 46 42 54 T84 54 T126 54 T168 54V78H0" fill="#379bd5" />
      <path d="M0 66 Q26 58 49 66 T98 66 T147 66 L160 64V78H0" fill="#117bbb" />
      <path
        d="M104 47h24m-18 5h11M39 17q6-5 11 0 5-5 11 0"
        stroke="white"
        stroke-width="2"
        fill="none"
        stroke-linecap="round"
      />
      <path d="M17 56l4-29h13l4 29z" fill="white" />
      <path d="M18 44h19l-1-6H19zm1-17h17v-9H19z" fill="#fa8068" />
      <path d="M15 19l12-9 13 9zM6 60l6-7 14-2 18 4 5 5z" fill="#38668a" />
    </g>
    <g v-else-if="region === 'seongsu'">
      <path d="M0 62Q40 52 80 60T160 57V78H0" fill="#f0bf96" />
      <path d="M32 26h96v41H32z" fill="#fffbec" />
      <path d="M42 36h43v23H42zm54 0h21v31H96z" fill="#936556" />
      <path d="M45 39h17v17H45zm20 0h17v17H65zm34 0h15v16H99z" fill="#ffe0a8" />
      <path d="M34 12h92l8 15H26z" fill="#fff9e5" />
      <path
        d="M34 12h13l-5 15a8 6 0 0 1-16 0zm26 0h13l-1 15a8 6 0 0 1-16 0zm26 0h13l3 15a8 6 0 0 1-16 0zm27 0h13l8 15a8 6 0 0 1-16 0z"
        fill="#d87550"
      />
      <path d="M19 66V41m122 26V48" stroke="#906441" stroke-width="4" />
      <ellipse cx="19" cy="41" rx="10" ry="17" fill="#82a579" />
      <circle cx="141" cy="46" r="11" fill="#a4b777" />
    </g>
    <g v-else>
      <circle cx="44" cy="26" r="13" fill="#ffa891" />
      <path d="M0 45L32 30L64 50L122 18L160 40V78H0" fill="#c0b9ea" />
      <path d="M0 54L29 42L65 63L139 37L160 44V78H0" fill="#9998d7" />
      <path d="M45 39h70v26H45z" fill="#f8d9bd" />
      <path d="M44 39h72v7H44z" fill="#5d998b" />
      <path d="M51 44v21m19-21v21m20-21v21m19-21v21" stroke="#b65e56" stroke-width="5" />
      <path
        d="M27 30q21 5 38-11h30q17 16 38 11l-12 11H39zM48 15q20 0 32-12 12 12 32 12l-7 6H55z"
        fill="#534d86"
      />
      <path d="M36 64h88v5H36zm-7 6h102v8H29z" fill="#fff5ea" />
      <path d="M0 78V59q23-12 47 19zm160 0V55q-27-6-42 23z" fill="#7772ad" />
    </g>
  </svg>
</template>
<script setup>
defineProps({ region: { type: String, required: true } })
</script>
