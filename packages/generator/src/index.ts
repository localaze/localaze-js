/** The generator as a library, for build tools that want it without a shell. */
export { run, usage } from './cli.js';
export { emitTypeScript } from './emitter.js';
export { lowerCamel, plan, reservedAccessors, type GenerationPlan, type PlanResult } from './plan.js';
