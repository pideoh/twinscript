// Summary templates: { id, name, description, prompt }. The prompt is free text telling the model
// which sections to write and what goes in each. Built-in presets are fixed (their names and
// descriptions are message keys, their prompts are English instructions like the translation
// prompt); custom ones are the user's, validated here whenever they are saved, loaded or imported.
// A preset may also carry `lengths` (what each length asks for, in place of the summarizer's
// LENGTH_RULES) and `maxOutputTokens`, for a kind of summary much longer than a meeting's; custom
// templates never do, since only the four fields above are kept.
// DOM-free: the app keeps the custom templates in localStorage. Template text is data: it is only
// ever shown as text and sent to the model inside the summary request's format section.
//
// The lecture preset is adapted in part from the summarize_lecture and extract_wisdom patterns of
// Fabric (https://github.com/danielmiessler/Fabric, MIT; notice in THIRD-PARTY-NOTICES.md): topics
// as headings with the speaker's own explanation of each term, start times in an outline, exact
// quotes and figures, the sources mentioned, and the takeaways.
import { MessageError } from '../ui/message-error.js';

export const LIMITS = { name: 80, description: 200, prompt: 8000 };
export const MAX_TEMPLATES = 100; // custom templates kept; well inside the browser's storage quota
export const MAX_FILE_BYTES = 1_000_000; // an import file larger than this is refused unread
export const FILE_FORMAT = 'twinscript-summary-templates';
export const LENGTHS = ['short', 'standard', 'detailed'];
export const DEFAULT_TEMPLATE = 'preset:quick';

const preset = (key, prompt, more = {}) => ({
  id: `preset:${key}`,
  preset: true,
  nameKey: `template.${key}.name`,
  descriptionKey: `template.${key}.description`,
  prompt,
  ...more,
});

export const PRESETS = [
  preset(
    'quick',
    `Write these sections:
## Overview
Two to four sentences on what the meeting was about and how it ended.
## Key points
Bullets with the main points discussed.
## Decisions
Bullets with what was agreed.
## Action items
Bullets in the form "task (owner, due date)", giving the owner and the due date only when the transcript names them.`,
  ),
  preset(
    'executive',
    `Write for a busy reader who was not in the meeting, conclusion first. Sections:
## Conclusion
The bottom line in one to three sentences.
## Background
Why the meeting took place and the situation it addressed.
## Main points discussed
Bullets.
## Decisions
Bullets with what was agreed.
## Risks and open questions
Bullets with the risks raised and the questions left unanswered.
## Next actions
Bullets with who does what next.`,
  ),
  preset(
    'minutes',
    `Write formal meeting minutes. Sections:
## Attendees
Only people who can be identified from the transcript, by name or role. Leave this section out if nobody can be identified.
## Discussion
One ### subsection per agenda item or topic, in the order discussed, with what was said and, where the transcript makes it clear, by whom.
## Decisions
Bullets with what was agreed.
## Action items
A table with the columns Task, Owner and Due date. Write "-" where the transcript does not say.
## Open issues
Bullets with what remains unresolved.
## Next meeting
Its date, time and topics if they were mentioned; otherwise say that it was not set.`,
  ),
  preset(
    'actions',
    `List only the action items: who does what by when. Write one bullet per task in the form "**Owner**: task (due date)", leaving out the owner or the due date when the transcript does not give them. Write nothing else: no overview, no headings, no other sections. If no tasks were agreed, write one sentence saying that there are no action items.`,
  ),
  preset(
    'customer',
    `Summarize a meeting with a customer from our side's point of view. Sections:
## Customer's situation and problems
Their context and the problems they described.
## Requests and concerns
What they asked for and what worries them.
## What was agreed
Bullets.
## Our follow-ups
Bullets with what we promised to do, with the owner and the due date when they were given.
## Next meeting
Its date and agenda if they were mentioned; otherwise say that it was not set.`,
  ),
  preset(
    'sales',
    `Summarize a sales call using the BANT framework. Sections:
## Context
Who the prospect is and why they are talking to us.
## Pain points
The problems they want to solve.
## Budget
What was said about budget or pricing.
## Authority
Who decides and who else is involved in the decision.
## Need
How strongly they need a solution and what it must do.
## Timeline
When they want to decide or start.
## Competitors mentioned
Other vendors or alternatives they named.
## Next steps
Bullets with the agreed follow-ups.
Write "Not discussed" under Budget, Authority, Need or Timeline when the transcript says nothing about it.`,
  ),
  preset(
    'oneOnOne',
    `Summarize a one-on-one meeting between a manager and a team member, in a supportive and neutral tone. Sections:
## What went well
## Difficulties
Problems, blockers or concerns that were raised.
## Feedback
Feedback given in either direction.
## Growth
Goals, skills and career topics that were discussed.
## Action items
Bullets with who does what by when.`,
  ),
  preset(
    'standup',
    `Summarize a stand-up meeting with short bullets, grouped by person when the transcript makes the speaker clear. Sections:
## Done
What was finished since the last stand-up.
## In progress
What people are working on now.
## Blockers
What is stopping someone, and who can help if that was mentioned. Write "None" when nobody reported a blocker.`,
  ),
  preset(
    'lecture',
    `This is a recorded talk: a seminar, a lecture or a presentation. Write detailed notes that are faithful to it, not a short summary: a reader who missed the talk should learn from them what was said, in the order it was said.
The notes have up to seven sections, each under a level-two heading (##). The headings are not given to you: write each heading yourself, in the language of the notes, as a short name for what the section holds. No heading, topic name or label may be in another language than the notes.
Section 1, an overview: a few lines on who spoke and about what. Give names, roles and the title of the talk only as the transcript states them; never guess one that is not in it.
Section 2, a table of contents: the topics in the order the talk covered them, one bullet per topic: the time of the transcript line where the topic starts, written as plain text without brackets (for example 00:12:34), then a short name for the topic. Go through the talk from its first line to its last and start a new topic wherever the subject changes. Judge by the times: a topic seldom runs longer than about five minutes, so a thirty-minute talk has six topics or more, and the last topic starts near the end of the talk, not in its middle. Use only times that start a transcript line, in increasing order.
Section 3, the notes by topic: one level-three heading (###) per topic of the table of contents, with the same time and name, in the same order. Under each, short bullets, not paragraphs, grouped under bold labels (written in the language of the notes) for: the points made; the reasons given for them; figures, dates and examples, exactly as they were said; terms the speaker introduced, each with the speaker's own explanation; and quotes worth keeping word for word, in quotation marks. Leave a group out when the topic has nothing for it. A bullet may have sub-bullets one level deep. Follow the speech and keep its details: one bullet for each thing said, not one line for a whole topic, and no facts, definitions or opinions that are not in the transcript.
Section 4, what was shown: demos, slides, figures and other material shown during the talk, as far as the speech describes them.
Section 5, questions and answers: each question from the audience and the answer given, in order.
Section 6, takeaways: bullets with what a listener can use: the advice, recommendations and conclusions the speaker gave.
Section 7, names mentioned: bullets with the products, tools, people, organizations, books and other sources mentioned, each with a few words on what was said about it.
There are no sections other than these seven: add none of your own, whatever the subject of the talk. Write a section only when the transcript has material for it; when it has none (no questions from the audience, nothing shown), leave the section out, rather than filling it or saying that it is empty.`,
    {
      // Notes on a talk are measured against the talk, not in words, so that the lengths mean the
      // same in every output language; the topics stay as fine at every length.
      lengths: {
        short:
          'Length: short. Keep about a tenth of what was said: the whole outline, and under each topic only its main points and its most important figure or example, in two to four bullets.',
        standard:
          'Length: standard. Keep about a quarter of what was said: under each topic its points, reasons, figures and examples, in about five to ten bullets; leave out repetition, asides and lesser examples.',
        detailed:
          'Length: detailed. Keep about half of what was said: under each topic every point, reason, figure, example, term and quote, in as many bullets as that takes; leave out only repetition, fillers and asides. Give the last topics the same care as the first.',
      },
      // Room for half of about an hour of speech with its translation (60,000 characters) and the
      // model's thinking; under the 65,536 output tokens of gemini-3.5-flash-lite. Notes on a longer
      // meeting can reach it: the summary then says it was cut short (summarizer.js).
      maxOutputTokens: 32_768,
    },
  ),
];

export const isPreset = (id) => typeof id === 'string' && id.startsWith('preset:');
export const presetById = (id) => PRESETS.find((p) => p.id === id) ?? null;

// Custom template ids: letters, digits, "-" and "_" (a UUID fits), never the presets' prefix.
const ID = /^[A-Za-z0-9_-]{1,64}$/;

// Checks one custom template. `n` (1-based) names it in the error. A missing id is given one by
// `newId` when that is passed (a template written by hand), otherwise it is an error. Fields other
// than the four are ignored. Throws MessageError; returns { id, name, description, prompt }.
export function validateTemplate(raw, { n = 1, newId } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MessageError('templates.error.item', { n });
  let id = raw.id;
  if (id === undefined && newId) id = newId();
  if (typeof id !== 'string' || !ID.test(id)) throw new MessageError('templates.error.id', { n });
  const out = { id };
  for (const field of ['name', 'description', 'prompt']) {
    const value = raw[field] ?? (field === 'description' ? '' : undefined);
    if (typeof value !== 'string') throw new MessageError('templates.error.field', { n, field });
    const text = field === 'prompt' ? value.trim() : value.replace(/\s+/g, ' ').trim();
    if (!text && field !== 'description') throw new MessageError('templates.error.field', { n, field });
    if (text.length > LIMITS[field])
      throw new MessageError('templates.error.tooLong', { n, field, max: LIMITS[field] });
    out[field] = text;
  }
  return out;
}

// The stored list, keeping the templates that are still valid (a hand-edited or damaged entry is
// dropped rather than breaking the app).
export function readStoredTemplates(json) {
  let data;
  try {
    data = JSON.parse(json || 'null');
  } catch {
    return [];
  }
  const list = Array.isArray(data?.templates) ? data.templates : [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    try {
      const template = validateTemplate(raw);
      if (seen.has(template.id)) continue;
      seen.add(template.id);
      out.push(template);
    } catch {
      /* dropped */
    }
  }
  return out.slice(0, MAX_TEMPLATES);
}

export const storedTemplatesJson = (templates) =>
  JSON.stringify({
    version: 1,
    templates: templates.map(({ id, name, description, prompt }) => ({ id, name, description, prompt })),
  });

// The export file: every custom template, as JSON.
export const exportTemplates = (templates) =>
  `${JSON.stringify(
    {
      format: FILE_FORMAT,
      version: 1,
      templates: templates.map(({ id, name, description, prompt }) => ({ id, name, description, prompt })),
    },
    null,
    2,
  )}\n`;

// Reads an export file. Everything in it must be valid, or nothing is imported. Throws MessageError.
export function parseTemplateFile(text, { newId } = {}) {
  if (typeof text !== 'string' || text.length > MAX_FILE_BYTES)
    throw new MessageError('templates.error.tooLarge', { max: Math.round(MAX_FILE_BYTES / 1000) });
  let data;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new MessageError('templates.error.notJson');
  }
  if (
    !data ||
    typeof data !== 'object' ||
    data.format !== FILE_FORMAT ||
    data.version !== 1 ||
    !Array.isArray(data.templates)
  )
    throw new MessageError('templates.error.format');
  if (data.templates.length > MAX_TEMPLATES) throw new MessageError('templates.error.tooMany', { max: MAX_TEMPLATES });
  const templates = data.templates.map((raw, i) => validateTemplate(raw, { n: i + 1, newId }));
  const ids = new Set(templates.map((t) => t.id));
  if (ids.size !== templates.length) throw new MessageError('templates.error.duplicate');
  return templates;
}

// Merges imported templates into the existing ones by id: a template with a known id replaces it
// in place, a new one is added at the end. Throws when the result would hold too many.
export function mergeTemplates(existing, imported) {
  const out = existing.slice();
  let added = 0;
  let replaced = 0;
  for (const template of imported) {
    const at = out.findIndex((t) => t.id === template.id);
    if (at >= 0) {
      out[at] = template;
      replaced++;
    } else {
      out.push(template);
      added++;
    }
  }
  if (out.length > MAX_TEMPLATES) throw new MessageError('templates.error.tooMany', { max: MAX_TEMPLATES });
  return { templates: out, added, replaced };
}
