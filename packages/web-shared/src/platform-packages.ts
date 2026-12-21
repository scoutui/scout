/**
 * Platform packages: the building blocks a platform itself ships, such as React
 * Native's `View`, `Text` and `Pressable`. Scout records their uses like any
 * package's, and the dashboard treats them like HTML elements: tagged
 * "platform" and left out of design-system lists unless asked for.
 */
export const PLATFORM_PACKAGES: readonly string[] = ["react-native", "react-native-web"];

/** Whether a package's components are a platform's building blocks rather than a design system's. */
export function isPlatformPackage(packageName: string | undefined | null): boolean {
  return packageName !== undefined && packageName !== null && PLATFORM_PACKAGES.includes(packageName);
}
