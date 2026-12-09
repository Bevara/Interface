/* The full solver this editor loads and writes into the pages it generates.
 *
 * One name, in one place: it was spelt mm_solver_1.0.1 in two services, and
 * the Showcase sandbox went on asking for ../accessors/mm_solver_1.0.1.* after
 * the site had moved to the registry's builds, where the solver is
 * mm_solver_1.0.5 - so the sandbox loaded nothing. Bump it with the solver
 * (see Interface/player/solver/CMakeLists.txt, VERSION). */
export const SOLVER = 'mm_solver_1.0.9';
