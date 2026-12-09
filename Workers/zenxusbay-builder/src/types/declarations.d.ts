declare module '@babel/standalone' {
  export function transform(
    code: string,
    options?: {
      filename?: string;
      presets?: Array<string | [string, Record<string, unknown>]>;
      plugins?: Array<string | [string, Record<string, unknown>]>;
      sourceMaps?: boolean | 'inline';
    },
  ): { code?: string | null; map?: unknown };
}
