import { NextRequest, NextResponse } from 'next/server';
import { readJson, writeJson } from '@/lib/store';

export const runtime = 'nodejs';

// Nov 30: the learner's own names for the steps (moves) of a page, kept for good: { "Yoma 6a": { "5:0": "Why out of
// his house?" } } — the key is the line the step starts on and which step on that line.
const FILE = 'moves/names.json';
type All = Record<string, Record<string, string>>;

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('ref') ?? '';
  const all = (await readJson<All>(FILE).catch(() => null)) ?? {};
  return NextResponse.json({ names: all[ref] ?? {} });
}
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const ref = String(b.ref ?? '').slice(0, 120), line = Number(b.line), k = Number(b.k) || 0;
  if (!ref || !Number.isInteger(line) || line < 1) return NextResponse.json({ error: 'ref and line needed' }, { status: 400 });
  const name = String(b.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const all = (await readJson<All>(FILE).catch(() => null)) ?? {};
  const page = { ...(all[ref] ?? {}) };
  if (name) page[`${line}:${k}`] = name; else delete page[`${line}:${k}`];
  if (Object.keys(page).length) all[ref] = page; else delete all[ref];
  await writeJson(FILE, all);
  return NextResponse.json({ ok: true, names: page });
}
