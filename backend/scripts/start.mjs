// Render builds before starting. Local development can run directly from a fresh checkout.
if (process.env.RENDER || process.env.NODE_ENV === 'production') {
  await import('../dist/server.js')
} else {
  const { tsImport } = await import('tsx/esm/api')
  await tsImport('../src/server.ts', import.meta.url)
}
