<template>
  <RouterLink to="/dashboard" class="flex items-center gap-2.5" aria-label="Travel Ledger home">
    <!-- Paper plane -->
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="brand-plane" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stop-color="#1f9fd6" />
          <stop offset="1" stop-color="#8be4ff" />
        </linearGradient>
      </defs>
      <path d="M30 2 2 14.2l9.4 3.6Z" fill="url(#brand-plane)" />
      <path d="M30 2 11.4 17.8l1.7 10.4 4.6-7Z" fill="#167fb2" />
      <path d="M30 2 17.7 21.2 25.4 25Z" fill="url(#brand-plane)" />
    </svg>
    <span class="text-[15px] font-semibold tracking-tight">Travel Ledger</span>
  </RouterLink>
</template>
