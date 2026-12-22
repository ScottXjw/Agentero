/** Batch full-text translation entry points for paper-library selections. */
import { commands } from "@/generated/bindings";
import { filterPapersByScope } from "@/lib/paper/api";
import type { PaperLibraryRow } from "@/lib/paper/types";
import { callCommand } from "@/lib/platform/ipc";

/**
 * A library paper has a local PDF layout to translate: HTML webpage snapshots
 * have no PDF, and rows whose local PDF probe failed cannot be translated.
 */
export function isTranslatableLibraryPaper(paper: PaperLibraryRow): boolean {
	return (
		Boolean(paper.path) && paper.has_pdf !== false && paper.type !== "html"
	);
}

/**
 * Papers reached by a folder selection: every catalog row under the folder
 * (recursive), so selecting a folder card covers its nested papers too.
 */
export function papersUnderLibraryFolders(
	papers: readonly PaperLibraryRow[],
	folders: readonly { path: string }[],
): PaperLibraryRow[] {
	if (folders.length === 0) return [];
	const seen = new Set<PaperLibraryRow>();
	for (const folder of folders) {
		for (const paper of filterPapersByScope([...papers], folder.path)) {
			seen.add(paper);
		}
	}
	return [...seen];
}

/**
 * Queue full-text translation for the selected papers through JobCenter.
 * Only papers with a local PDF are submitted; duplicates collapse. Returns
 * the number of papers enqueued and how many were eligible.
 */
export async function enqueueLibraryFullTextTranslation(opts: {
	vaultPath: string;
	papers: PaperLibraryRow[];
}): Promise<{ queued: number; targets: number }> {
	const paths = [
		...new Set(
			opts.papers
				.filter(isTranslatableLibraryPaper)
				.map((paper) => paper.path)
				.filter((path): path is string => Boolean(path)),
		),
	];
	if (paths.length === 0) return { queued: 0, targets: 0 };
	const queued = await callCommand(
		() =>
			commands.jobLayoutTranslateEnqueueMany({
				vaultPath: opts.vaultPath,
				paths,
			}),
		{ fallback: "layout translation enqueue failed" },
	);
	return { queued, targets: paths.length };
}
