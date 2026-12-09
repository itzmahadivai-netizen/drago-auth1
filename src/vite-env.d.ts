/** Minimal Vite asset declarations without forcing TypeScript to load vite/client. */
declare module '*.css' {
  const stylesheet: string;
  export default stylesheet;
}
