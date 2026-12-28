/** Packages whose components are a platform's building blocks (`View`, `Text`), which lists treat like HTML elements. */
export const PLATFORM_PACKAGES: readonly string[] = ["react-native", "react-native-web"];

export function isPlatformPackage(packageName: string | undefined | null): boolean {
  return packageName !== undefined && packageName !== null && PLATFORM_PACKAGES.includes(packageName);
}
