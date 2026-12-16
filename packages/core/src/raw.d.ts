// Vite/Vitest `?raw` imports: tests read repository files as text.
declare module "*?raw" {
  const text: string;
  export default text;
}
