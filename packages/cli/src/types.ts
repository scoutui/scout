export type ResolvedConfig = {
  configPath: string;
  configDir: string;
  repoId?: string;
  host?: string;
  branch?: string;
  include?: string[];
  exclude: string[];
  gitignore: boolean;
  tsconfigPath?: string;
  /** Suffixes tried before each extension when resolving imports (React Native's `.ios`); overrides the tsconfig's. */
  moduleSuffixes?: string[];
  aliases?: Record<string, string[]>;
  install?: string;
};
