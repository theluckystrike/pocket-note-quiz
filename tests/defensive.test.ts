import { describe, expect, it } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import { applyMarks, clearMarks, inFolder, parseQuestions, stripMark, type Response } from '../src/quiz';
import PocketNoteQuizPlugin from '../src/main';
import manifest from '../manifest.json';

describe('defensive edge cases', () => {
	it('skips UTF-8 BOM-prefixed YAML frontmatter and preserves BOM and CRLF line endings on mark writes', () => {
		const note = '\uFEFF---\r\ntitle: Is this frontmatter?\r\n---\r\nWhat is 2 + 2?\r\n4\r\n';
		const cards = parseQuestions(note, '?', 'math.md');
		expect(cards).toHaveLength(1);
		expect(cards[0]!.question).toBe('What is 2 + 2?');
		expect(cards[0]!.answer).toBe('4');

		const marked = applyMarks(note, [{ ...cards[0]!, result: 'correct' }], '?');
		expect(marked.applied).toBe(1);
		expect(marked.skipped).toBe(0);
		expect(marked.text).toBe('\uFEFF---\r\ntitle: Is this frontmatter?\r\n---\r\nWhat is 2 + 2?✅\r\n4\r\n');
		expect(clearMarks(marked.text, '?')).toBe(note);
	});

	it('handles null, empty, and non-string inputs safely', () => {
		expect(parseQuestions(null as unknown as string)).toEqual([]);
		expect(parseQuestions('Q?\nA', '   ')).toEqual([]);
		expect(stripMark(null as unknown as string)).toBe('');
		expect(clearMarks(null as unknown as string)).toBe('');
		expect(applyMarks(null as unknown as string, [])).toEqual({ text: '', applied: 0, skipped: 0 });
		expect(applyMarks('Q?\nA', [])).toEqual({ text: 'Q?\nA', applied: 0, skipped: 0 });
	});

	it('skips responses with NaN, float, or negative line numbers in applyMarks', () => {
		const note = 'What is 2 + 2?\n4\n';
		const bad: Response[] = [
			{ path: 'a.md', line: Number.NaN, question: 'What is 2 + 2?', answer: '4', mark: null, result: 'correct' },
			{ path: 'a.md', line: -1, question: 'What is 2 + 2?', answer: '4', mark: null, result: 'wrong' },
			{ path: 'a.md', line: 0.5, question: 'What is 2 + 2?', answer: '4', mark: null, result: 'correct' },
		];
		const res = applyMarks(note, bad, '?');
		expect(res).toEqual({ text: note, applied: 0, skipped: 3 });
	});

	it('normalizes Windows backslashes and leading/trailing slashes in inFolder', () => {
		expect(inFolder('Notes\\Bio\\cell.md', 'Notes\\Bio\\')).toBe(true);
		expect(inFolder('/Notes/Bio/cell.md', '/Notes/Bio/')).toBe(true);
		expect(inFolder('Notes/Biology/cell.md', 'Notes/Bio')).toBe(false);
		expect(inFolder('root.md', '/')).toBe(true);
		expect(inFolder(null as unknown as string, 'Notes')).toBe(false);
	});

	it('guards plugin actions and cleans up references on onunload()', async () => {
		const app = App.createConfigured__({ files: { 'notes/a.md': 'Q?\nA\n' } });
		const plugin = new PocketNoteQuizPlugin(app as never, manifest as never);
		plugin.onunload();
		expect(plugin.quiz).toBeNull();
		expect(plugin.pro).toBeNull();
		let ran = false;
		await plugin.run(async () => {
			ran = true;
		});
		expect(ran).toBe(false);
		const res = await plugin.apply([{ path: 'notes/a.md', line: 0, question: 'Q?', answer: 'A', mark: null, result: 'correct' }], '?');
		expect(res).toEqual({ applied: 0, skipped: 0 });
	});
});
