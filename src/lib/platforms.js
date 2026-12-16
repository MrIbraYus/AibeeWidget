// Single source of truth for the platforms the app tracks.
export const PLATFORMS = [
  { id: 'linkedin', name: 'LinkedIn', color: '#0A66C2', defaultTime: '09:00' },
  { id: 'instagram', name: 'Instagram', color: '#E1306C', defaultTime: '12:30' },
  { id: 'tiktok', name: 'TikTok', color: '#0A9DA8', defaultTime: '18:00' },
];
export const PLATFORM_IDS = PLATFORMS.map((p) => p.id);
export const platformById = (id) => PLATFORMS.find((p) => p.id === id);
export const STATUSES = ['posted', 'skipped'];
