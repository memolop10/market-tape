/** Une clases ignorando valores vacíos, sin dependencias. */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ')
}
