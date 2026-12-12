<script setup lang="ts">
/** Dotted world map with glowing destinations and flight paths. Generated: no map data to download. */
</script>

<template>
  <svg viewBox="0 0 720 272" fill="none" aria-hidden="true">
    <defs>
      <pattern id="wm-dots" width="5.2" height="5.2" patternUnits="userSpaceOnUse">
        <circle cx="2.6" cy="2.6" r="1.15" />
      </pattern>
      <clipPath id="wm-clip"><path d="M24 28L36 20L80 20L110 16L170 16L200 12L236 28L250 56L228 70L220 76L208 90L198 98L200 110L192 100L180 102L166 108L166 116L176 124L186 118L184 130L194 142L202 144L190 136L176 130L150 120L140 112L130 100L124 92L112 80L110 64L94 48L60 40L40 44L30 36ZM250 40L272 40L320 20L324 0L280 -6L240 -4L220 6L244 20ZM312 32L332 32L332 27L316 27ZM200 144L216 136L240 140L260 160L290 170L284 186L280 204L264 212L254 226L244 236L230 244L228 260L220 268L212 260L214 240L218 220L220 196L208 188L198 170L200 160ZM340 88L342 74L356 72L350 64L358 60L366 58L376 52L380 46L370 42L370 36L388 28L400 20L420 18L440 24L448 28L444 40L440 64L420 68L416 78L406 86L400 80L390 84L384 72L376 72L366 76L356 86ZM348 60L362 58L364 54L356 48L354 42L348 44L350 52ZM326 118L328 134L336 144L346 152L360 150L376 152L380 164L384 172L386 184L384 196L390 214L396 228L404 228L414 226L424 216L430 208L430 196L440 190L440 176L444 164L456 152L462 138L448 138L446 134L438 128L434 118L426 104L424 98L410 96L400 98L382 94L380 86L366 86L350 88L340 100L334 106ZM448 210L454 210L460 192L458 184L448 194ZM432 100L430 104L438 116L446 134L450 134L464 128L474 122L478 116L472 108L462 112L460 106L456 100L448 96L438 96ZM416 78L420 68L440 64L444 40L448 28L440 24L480 20L500 14L520 14L560 6L580 8L620 16L660 16L680 20L700 20L720 24L720 30L700 40L680 44L670 56L646 60L640 70L624 74L616 84L612 90L604 80L596 84L604 96L600 108L580 118L576 128L572 140L560 134L560 148L566 158L556 144L554 128L544 118L536 116L520 130L514 144L506 126L504 118L492 110L474 110L472 106L464 104L456 100L448 86L432 86L414 86L412 80ZM620 98L630 92L640 88L644 80L642 70L650 72L640 78L632 88L622 92ZM550 150L570 172L590 176L600 178L610 176L600 166L596 158L580 160L568 156L560 154ZM578 158L586 152L596 148L598 158L592 168L580 166ZM622 162L642 166L660 180L642 178L628 168ZM588 204L604 196L620 184L634 184L634 192L642 182L652 198L666 212L662 228L652 238L636 230L622 222L596 230L590 228ZM704 230L716 236L708 244L696 252L692 250L704 240Z" /></clipPath>
    </defs>
    <rect class="wm-land" width="720" height="272" fill="url(#wm-dots)" clip-path="url(#wm-clip)" />
    <g class="wm-routes" stroke-width="1.4" stroke-linecap="round">
      <path d="M437.4 142Q454.0 95.8 470.6 109.6" style="animation-delay: 0s" />
      <path d="M470.6 109.6Q415.2 23.3 359.8 57" style="animation-delay: -1.2s" />
      <path d="M470.6 109.6Q555.0 29.1 639.4 88.6" style="animation-delay: -2.4s" />
      <path d="M359.8 57Q285.9 12.8 212 78.6" style="animation-delay: -3.5999999999999996s" />
    </g>
    <g class="wm-pins">
      <g transform="translate(359.8 57)" class="wm-pin">
        <circle r="7" class="wm-pulse" style="animation-delay: 0s" />
        <circle r="3" />
      </g>
      <g transform="translate(212 78.6)" class="wm-pin">
        <circle r="7" class="wm-pulse" style="animation-delay: 0.5s" />
        <circle r="3" />
      </g>
      <g transform="translate(639.4 88.6)" class="wm-pin">
        <circle r="7" class="wm-pulse" style="animation-delay: 1s" />
        <circle r="3" />
      </g>
      <g transform="translate(364.7 62.3)" class="wm-pin">
        <circle r="7" class="wm-pulse" style="animation-delay: 1.5s" />
        <circle r="3" />
      </g>
      <g transform="translate(437.4 142)" class="wm-accent">
        <circle r="7" class="wm-pulse" style="animation-delay: 2s" />
        <circle r="3" />
      </g>
      <g transform="translate(470.6 109.6)" class="wm-accent">
        <circle r="7" class="wm-pulse" style="animation-delay: 2.5s" />
        <circle r="3" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
#wm-dots circle {
  fill: var(--color-electric);
}
.wm-land {
  opacity: 0.45;
}
.wm-routes path {
  stroke: var(--color-electric);
  stroke-dasharray: 3 6;
  opacity: 0.75;
  animation: wm-flow 2.4s linear infinite;
}
.wm-pin {
  fill: var(--color-electric);
}
.wm-accent {
  fill: var(--color-accent);
}
.wm-pulse {
  opacity: 0.35;
  transform-origin: center;
  transform-box: fill-box;
  animation: wm-pulse 2.6s ease-out infinite;
}
@keyframes wm-flow {
  to {
    stroke-dashoffset: -18;
  }
}
@keyframes wm-pulse {
  0% {
    transform: scale(0.4);
    opacity: 0.6;
  }
  100% {
    transform: scale(1.6);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .wm-routes path,
  .wm-pulse {
    animation: none;
  }
}
</style>
