<script setup lang="ts">
/** Dusk over a lake: mountains, a city spire, reflections and a passing plane. Drawn in SVG, so it works offline. */
</script>

<template>
  <svg viewBox="0 0 240 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b2733" stop-opacity="0" />
        <stop offset="0.45" stop-color="#0e3542" stop-opacity="0.75" />
        <stop offset="0.72" stop-color="#1d5a5f" />
      </linearGradient>
      <radialGradient id="scene-glow" cx="0.62" cy="0.7" r="0.45">
        <stop offset="0" stop-color="#7fd6c4" stop-opacity="0.35" />
        <stop offset="1" stop-color="#7fd6c4" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="scene-water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#174a52" />
        <stop offset="1" stop-color="#060a12" />
      </linearGradient>
      <g id="scene-land">
        <path d="M0 150 L22 118 L38 132 L62 96 L84 126 L100 112 L126 140 L150 118 L176 136 L204 104 L240 128 L240 210 L0 210Z" fill="#123d48" />
        <path d="M0 176 L18 150 L40 168 L58 146 L86 178 L112 160 L136 186 L168 172 L200 188 L240 170 L240 210 L0 210Z" fill="#0b2a33" />
        <!-- City spire and towers -->
        <path d="M176 210 L176 168 L180 168 L180 140 L183 140 L184 92 L185 140 L188 140 L188 168 L192 168 L192 210Z" fill="#081f27" />
        <rect x="160" y="178" width="9" height="32" fill="#081f27" />
        <rect x="196" y="172" width="11" height="38" fill="#081f27" />
        <rect x="210" y="186" width="8" height="24" fill="#081f27" />
        <rect x="148" y="190" width="8" height="20" fill="#081f27" />
        <!-- Pines on the left shore -->
        <path d="M14 210 L20 186 L26 210Z M30 210 L37 180 L44 210Z M46 210 L51 192 L56 210Z" fill="#071b21" />
      </g>
      <clipPath id="scene-water-clip"><rect x="0" y="210" width="240" height="90" /></clipPath>
    </defs>

    <rect width="240" height="210" fill="url(#scene-sky)" />
    <rect width="240" height="300" fill="url(#scene-glow)" />
    <!-- Stars -->
    <g fill="#cfefff">
      <circle cx="30" cy="40" r="0.9" opacity="0.6" />
      <circle cx="80" cy="22" r="0.7" opacity="0.5" />
      <circle cx="140" cy="48" r="0.8" opacity="0.55" />
      <circle cx="200" cy="30" r="1" opacity="0.6" />
      <circle cx="222" cy="66" r="0.7" opacity="0.45" />
      <circle cx="110" cy="70" r="0.6" opacity="0.4" />
    </g>
    <!-- A plane with its trail -->
    <path d="M40 92 C 70 80, 100 74, 128 72" stroke="#9fe3f5" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="2 4" fill="none" />
    <path d="M128 72 l7 -2.2 l-2.4 -1.2 l1.2 -0.6 l3.6 1.3 l4 -1.4 c1.2 -0.4 2 0.6 0.8 1.2 l-4 1.6 l1 3.6 l-1.3 0.5 l-2.2 -3 l-5.2 1.9Z" fill="#d6f3ff" opacity="0.8" />

    <use href="#scene-land" />
    <rect y="210" width="240" height="90" fill="url(#scene-water)" />
    <!-- Reflection -->
    <g clip-path="url(#scene-water-clip)" opacity="0.32">
      <use href="#scene-land" transform="translate(0 420) scale(1 -1)" />
    </g>
    <g stroke="#9fe3f5" stroke-opacity="0.18" stroke-width="0.8">
      <path d="M150 222 h40 M120 236 h30 M170 248 h46 M40 230 h28 M70 258 h36" />
    </g>
  </svg>
</template>
