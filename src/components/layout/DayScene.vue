<script setup lang="ts">
/** Daytime: an airliner over soft clouds and a city skyline. Bright theme's sidebar art. */
</script>

<template>
  <svg viewBox="0 0 240 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="day-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0" />
        <stop offset="0.45" stop-color="#d4e8fc" stop-opacity="0.9" />
        <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="day-tower" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fa9db" />
        <stop offset="1" stop-color="#b8d3f0" />
      </linearGradient>
      <filter id="day-cloud" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="5" /></filter>
    </defs>
    <rect width="240" height="300" fill="url(#day-sky)" />

    <!-- Airliner -->
    <g transform="translate(118 70) rotate(-14) scale(0.42)">
      <path d="M40 -6 L -2 -46 L 14 -46 L 72 -6Z" fill="#9bb7d8" />
      <path d="M-44 -4 L -66 -40 L -50 -40 L -22 -6Z" fill="#2f6fd0" />
      <path d="M-40 4 L -64 18 L -50 18 L -22 6Z" fill="#8fb0d6" />
      <path d="M-58 0 C -58 -6, -46 -9, -24 -9 L 118 -9 C 140 -9, 156 -4, 160 2 C 156 7, 140 10, 118 10 L -24 9 C -46 9, -58 6, -58 0Z" fill="#ffffff" />
      <path d="M-24 4 L 118 5 C 136 5, 150 4, 158 3" stroke="#2f6fd0" stroke-width="3" fill="none" />
      <path d="M36 6 L -8 54 L 10 54 L 76 7Z" fill="#dbe8f6" />
      <ellipse cx="34" cy="20" rx="16" ry="6.5" fill="#c3d6ec" />
      <g fill="#5b7fae"><circle cx="20" cy="-3" r="1.6" /><circle cx="32" cy="-3" r="1.6" /><circle cx="44" cy="-3" r="1.6" /><circle cx="56" cy="-3" r="1.6" /><circle cx="68" cy="-3" r="1.6" /><circle cx="80" cy="-3" r="1.6" /></g>
    </g>

    <!-- Clouds behind the city -->
    <g filter="url(#day-cloud)" fill="#ffffff">
      <ellipse cx="40" cy="168" rx="70" ry="22" />
      <ellipse cx="200" cy="160" rx="70" ry="20" />
      <ellipse cx="120" cy="178" rx="60" ry="16" opacity="0.8" />
    </g>

    <!-- Skyline -->
    <g fill="url(#day-tower)">
      <path d="M150 260 L150 190 L154 190 L154 150 L157 150 L158 104 L159 150 L162 150 L162 190 L166 190 L166 260Z" />
      <rect x="22" y="200" width="14" height="60" rx="1" />
      <rect x="38" y="184" width="16" height="76" rx="1" />
      <rect x="56" y="210" width="12" height="50" rx="1" />
      <path d="M72 260 L72 196 L80 180 L88 196 L88 260Z" />
      <rect x="92" y="204" width="14" height="56" rx="1" />
      <rect x="110" y="190" width="12" height="70" rx="1" />
      <rect x="126" y="214" width="18" height="46" rx="1" />
      <rect x="170" y="198" width="14" height="62" rx="1" />
      <rect x="188" y="212" width="16" height="48" rx="1" />
      <rect x="208" y="194" width="12" height="66" rx="1" />
    </g>
    <!-- Haze over the street level -->
    <g filter="url(#day-cloud)" fill="#ffffff">
      <ellipse cx="60" cy="266" rx="120" ry="26" />
      <ellipse cx="200" cy="270" rx="110" ry="26" />
    </g>
  </svg>
</template>
