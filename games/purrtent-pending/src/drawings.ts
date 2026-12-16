/** The bundled patent drawing sheets. Vite inlines each one into the single-file build. */
import barcode from "./drawings/barcode.webp";
import mouse from "./drawings/mouse.webp";
import mousetrap from "./drawings/mousetrap.webp";
import spring from "./drawings/spring.webp";
import straw from "./drawings/straw.webp";
import type { DrawingId } from "./ids";

export const DRAWINGS: Record<DrawingId, string> = { barcode, mouse, mousetrap, spring, straw };
