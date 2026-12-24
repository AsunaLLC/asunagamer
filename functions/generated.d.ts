/** Written by `pnpm assemble`, so it doesn't exist on a fresh checkout. */
declare module "*/generated/locked.json" {
  const bundle: import("../apps/web/edge/lock").LockedBundle;
  export default bundle;
}
