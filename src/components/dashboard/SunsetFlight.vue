<script setup lang="ts">
/** Sunset over a sea of clouds. Pure SVG: no photo to download. The airliner is FlightPlane. */
</script>

<template>
  <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sf-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a1830" />
        <stop offset="0.38" stop-color="#1c3d66" />
        <stop offset="0.62" stop-color="#6f6f8f" />
        <stop offset="0.78" stop-color="#e08a5c" />
        <stop offset="0.9" stop-color="#f6b779" />
      </linearGradient>
      <radialGradient id="sf-sun" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fff1c9" />
        <stop offset="0.25" stop-color="#ffd28a" stop-opacity="0.9" />
        <stop offset="1" stop-color="#ff9e5e" stop-opacity="0" />
      </radialGradient>
      <filter id="sf-soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
      <filter id="sf-softer" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
    </defs>

    <rect width="800" height="300" fill="url(#sf-sky)" />
    <circle cx="560" cy="232" r="150" fill="url(#sf-sun)" />

    <!-- Far cloud bank, lit pink-orange -->
    <g filter="url(#sf-soft)" fill="#f2a983" opacity="0.8">
      <ellipse cx="120" cy="238" rx="170" ry="26" />
      <ellipse cx="420" cy="244" rx="200" ry="24" />
      <ellipse cx="720" cy="236" rx="160" ry="28" />
    </g>
    <!-- Near clouds -->
    <g filter="url(#sf-softer)">
      <ellipse cx="80" cy="282" rx="150" ry="36" fill="#f7cdb2" />
      <ellipse cx="300" cy="292" rx="190" ry="34" fill="#f3bfa2" />
      <ellipse cx="560" cy="286" rx="170" ry="38" fill="#f8d6bf" />
      <ellipse cx="780" cy="290" rx="150" ry="34" fill="#efb396" />
      <ellipse cx="200" cy="262" rx="90" ry="18" fill="#fde3d0" opacity="0.8" />
      <ellipse cx="660" cy="258" rx="110" ry="18" fill="#fde3d0" opacity="0.7" />
    </g>

  </svg>
</template>
