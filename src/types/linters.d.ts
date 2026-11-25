declare module "text-readability" { const rs: { fleschKincaidGrade(text: string): number; fleschReadingEase(text: string): number }; export default rs; }
declare module "write-good" { function writeGood(text: string, opts?: Record<string, boolean>): { index: number; offset: number; reason: string }[]; export default writeGood; }
