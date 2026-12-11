<script setup lang="ts">
/** An airliner climbing to the right with its contrail. */
</script>

<template>
  <svg viewBox="0 0 440 160" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="fp-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2a3a55" />
        <stop offset="1" stop-color="#0d1626" />
      </linearGradient>
      <linearGradient id="fp-trail" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0" />
        <stop offset="1" stop-color="#ffffff" stop-opacity="0.6" />
      </linearGradient>
    </defs>
    <!-- Contrail and airliner, climbing to the right -->
    <path d="M0 140 L 270 68" stroke="url(#fp-trail)" stroke-width="3" stroke-linecap="round" />
    <path d="M0 148 L 270 74" stroke="url(#fp-trail)" stroke-width="2" stroke-linecap="round" opacity="0.6" />
    <g transform="translate(270 62) rotate(-15)">
      <!-- far wing -->
      <path d="M40 -6 L -2 -46 L 14 -46 L 72 -6Z" fill="#1a2639" />
      <!-- tail -->
      <path d="M-44 -4 L -66 -40 L -50 -40 L -22 -6Z" fill="url(#fp-body)" />
      <path d="M-40 4 L -64 18 L -50 18 L -22 6Z" fill="#14203a" />
      <!-- fuselage -->
      <path d="M-58 0 C -58 -6, -46 -9, -24 -9 L 118 -9 C 140 -9, 156 -4, 160 2 C 156 7, 140 10, 118 10 L -24 9 C -46 9, -58 6, -58 0Z" fill="url(#fp-body)" />
      <!-- near wing + engine -->
      <path d="M36 6 L -8 54 L 10 54 L 76 7Z" fill="#101a2c" />
      <ellipse cx="34" cy="20" rx="16" ry="6.5" fill="#1d2b44" />
      <!-- windows and lit belly line -->
      <g fill="#ffd9a8" opacity="0.7">
        <circle cx="10" cy="-3" r="1.4" /><circle cx="20" cy="-3" r="1.4" /><circle cx="30" cy="-3" r="1.4" />
        <circle cx="40" cy="-3" r="1.4" /><circle cx="50" cy="-3" r="1.4" /><circle cx="60" cy="-3" r="1.4" />
        <circle cx="70" cy="-3" r="1.4" /><circle cx="80" cy="-3" r="1.4" /><circle cx="90" cy="-3" r="1.4" />
      </g>
      <path d="M-24 9 L 118 10 C 140 10, 154 7, 158 4" stroke="#ffb27a" stroke-opacity="0.55" stroke-width="1.5" fill="none" />
    </g>
  </svg>
</template>
