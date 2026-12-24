/** Everything in the core works on these plain shapes. No network, no clock, no page. */
export type Unit = "lb" | "kg";
export type SetKind = "warmup" | "normal" | "failure" | "dropset";

export interface SetRec {
  kg: number;
  reps: number;
  kind: SetKind;
  rpe: number | null;
}

export interface Entry {
  /** Exercise template id from Hevy, or the title when the log came from a file. */
  ex: string;
  title: string;
  sets: SetRec[];
}

export interface Workout {
  id: string;
  title: string;
  /** Start of the workout, milliseconds. */
  t: number;
  entries: Entry[];
}

/** What the exercise is lifted with. It decides the drawing and nothing else. */
export type Gear = "barbell" | "dumbbell" | "stack" | "kettlebell" | "other";

export interface TemplateInfo {
  type: string;
  equipment: string;
}
export type Templates = Record<string, TemplateInfo>;
