import printed from "../../data/printed-categories.json";
import raw from "../../data/questions.json";
import type { Question } from "./types";

/** The learning subject is ours; the printed category is the official one on the question sheet, kept apart from it. */
export const questions = (raw as Omit<Question, "printedCategory">[]).map((q): Question => ({ ...q, printedCategory: (printed as Record<string, string>)[q.id]! }));
export const byId = new Map(questions.map((q) => [q.id, q]));
export const SUBJECTS = ["Mathematics", "Physics", "Chemistry", "Biology and Life Science", "Energy", "Earth and Space Science"];
/** Whether a question belongs to a subject chosen for practice. Energy also takes in what the official sheets call Energy. */
export const inSubject = (q: Question, name: string) => q.subject === name || (name === "Energy" && q.printedCategory === "Energy");
/** The subject said and shown before a question. Players hear Energy whenever the official sheet says Energy. */
export const announcedSubject = (q: Question) => (q.printedCategory === "Energy" ? "Energy" : q.subject);
