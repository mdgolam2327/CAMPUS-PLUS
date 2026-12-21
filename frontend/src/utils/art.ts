declare global {
  interface Window {
    campusArt?: Record<string, string>
  }
}
export function art(path: string) {
  return typeof window === 'undefined' ? path : (window.campusArt?.[path] ?? path)
}
