// Tipos mínimos de Node para las pruebas (el proyecto usa los tipos de Workers; las pruebas corren en Node).
declare module 'node:fs' {
  export function readFileSync(ruta: string | URL, codificacion: 'utf8'): string;
  export function existsSync(ruta: string | URL): boolean;
  export function readdirSync(ruta: string | URL): string[];
  export function statSync(ruta: string | URL): { isDirectory(): boolean };
}
declare module 'node:path' {
  export function join(...partes: string[]): string;
}
declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}
interface ImportMeta {
  readonly url: string;
}
