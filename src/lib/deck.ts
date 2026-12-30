export type Slide = {
  title: string;
  body: string;
  notes: string;
  label: string;
  art: number;
};
export type Deck = { name: string; slides: Slide[] };
export const blank = (): Slide => ({
  title: "New slide",
  body: "Add a supporting idea",
  notes: "",
  label: "Key idea",
  art: 1,
});
export const sample: Deck = {
  name: "The Future of Work",
  slides: [
    [
      "The Future of Work",
      "How AI is reshaping the way we work, collaborate, and create.",
      "Start by asking the audience how many of them used AI at work this week. Pause for a show of hands before introducing the topic.",
      "Research brief",
    ],
    [
      "A shifting landscape",
      "From routine tasks to creative work, AI is changing where teams spend their time.",
      "Ask which task they would most like to hand off.",
      "Context",
    ],
    [
      "AI as a collaborator",
      "Draft a proposal. Test an assumption. Explore an unexpected direction.",
      "Walk through an example of brainstorming with AI and reviewing its ideas.",
      "Opportunity",
    ],
    [
      "The human advantage",
      "Judgment, empathy, and accountability still belong to people.",
      "Describe a decision that requires understanding a client's needs.",
      "People",
    ],
    [
      "Redesigning teamwork",
      "Agree on what to automate, what to review, and who makes the final call.",
      "Ask how the team would review an AI-written brief.",
      "Strategy",
    ],
    [
      "Start with one task",
      "Choose a small experiment and compare quality and time saved.",
      "Close with an invitation to share one experiment next week.",
      "Next steps",
    ],
  ].map(([title, body, notes, label], i) => ({
    title,
    body,
    notes,
    label,
    art: i % 3,
  })),
};
export const modes = ["Learn", "Create", "Rehearse"] as const;
export type Mode = (typeof modes)[number];
export type Message = { role: "user" | "assistant"; content: string };
export type Reply = { answer: string; proposal?: Deck | null };
