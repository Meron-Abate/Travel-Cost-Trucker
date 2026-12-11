<script setup lang="ts">
/** Bright theme trip card: a clear blue sky, clouds and a city skyline with a tall spire. */
</script>

<template>
  <svg viewBox="0 0 800 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="dc-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1f63d1" />
        <stop offset="0.55" stop-color="#4f97ea" />
        <stop offset="1" stop-color="#a9d0f6" />
      </linearGradient>
      <radialGradient id="dc-sun" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.85" />
        <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="dc-tower" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3f74c4" />
        <stop offset="1" stop-color="#8bb6ea" />
      </linearGradient>
      <filter id="dc-cloud" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="8" /></filter>
    </defs>
    <rect width="800" height="300" fill="url(#dc-sky)" />
    <circle cx="700" cy="40" r="140" fill="url(#dc-sun)" />
    <g filter="url(#dc-cloud)" fill="#ffffff">
      <ellipse cx="560" cy="70" rx="120" ry="18" opacity="0.55" />
      <ellipse cx="250" cy="110" rx="140" ry="16" opacity="0.35" />
      <ellipse cx="760" cy="150" rx="120" ry="24" opacity="0.6" />
    </g>
    <!-- Skyline, right side -->
    <g fill="url(#dc-tower)">
      <path d="M640 300 L640 190 L648 190 L648 120 L653 120 L656 24 L659 120 L664 120 L664 190 L672 190 L672 300Z" />
      <path d="M646 160 L666 160 L666 168 L646 168Z" fill="#c9defa" />
      <rect x="440" y="230" width="22" height="70" rx="2" />
      <rect x="466" y="205" width="26" height="95" rx="2" />
      <path d="M498 300 L498 214 L512 190 L526 214 L526 300Z" />
      <rect x="532" y="180" width="24" height="120" rx="2" />
      <rect x="560" y="214" width="20" height="86" rx="2" />
      <rect x="586" y="196" width="22" height="104" rx="2" />
      <rect x="612" y="222" width="22" height="78" rx="2" />
      <rect x="680" y="206" width="24" height="94" rx="2" />
      <rect x="708" y="186" width="22" height="114" rx="2" />
      <rect x="734" y="220" width="26" height="80" rx="2" />
      <rect x="764" y="200" width="30" height="100" rx="2" />
    </g>
    <g fill="#ffffff" opacity="0.35">
      <rect x="538" y="190" width="3" height="100" /><rect x="547" y="190" width="3" height="100" />
      <rect x="714" y="196" width="3" height="96" /><rect x="722" y="196" width="3" height="96" />
    </g>
    <g filter="url(#dc-cloud)" fill="#ffffff">
      <ellipse cx="420" cy="296" rx="200" ry="26" opacity="0.8" />
      <ellipse cx="700" cy="298" rx="200" ry="28" opacity="0.85" />
    </g>
  </svg>
</template>
