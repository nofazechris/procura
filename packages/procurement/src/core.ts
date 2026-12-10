/**
 * Browser-safe entry point: the pure, deterministic engine with no database or Node imports.
 * Demo mode in the web app runs this exact code on sample data, so the demo shows the real logic.
 */
export * from "./types";
export * from "./evidence";
export * from "./eligibility";
export * from "./comparison";
export * from "./purchase-order";
export * from "./providers/types";
export * from "./providers/demo";
export * from "./baskets";
export * from "./verification";
export * from "./risk";
export * from "./calls";
