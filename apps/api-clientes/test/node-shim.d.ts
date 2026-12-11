// Tipos mínimos de Node para las pruebas (el proyecto usa los tipos de Workers; las pruebas corren en Node).
declare module 'node:fs' {
  export function readFileSync(ruta: string | URL, codificacion: 'utf8'): string;
  export function existsSync(ruta: string | URL): boolean;
}
interface ImportMeta {
  readonly url: string;
}
